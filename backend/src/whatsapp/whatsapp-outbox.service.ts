import { Inject, Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { WhatsAppMessage, WhatsAppMessageKind } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CronLockService } from '../common/cron-lock.service';
import { getQuietWindow } from '../common/quiet-hours';
import { OutsideCustomerWindowError, WhatsAppProvider } from './providers/whatsapp.provider';
import { WhatsAppSessionService } from './whatsapp-session.service';
import { WhatsAppConfigService } from './whatsapp-config.service';
import { WHATSAPP_ENV, WhatsAppEnv } from './whatsapp.env';
import { capMessage } from './format';
import {
  COALESCE_WINDOW_MS,
  MAX_ATTEMPTS,
  NOTIFICATION_HOLD_MS,
  PROACTIVE_TTL_MS,
  canCoalesce,
  decideSend,
  globalGapMs,
  mergeBodies,
  retryBackoffMs,
  startOfCairoDay,
  typingDelayMs,
} from './scheduling';

export interface EnqueueInput {
  conversationId: string;
  kind: WhatsAppMessageKind;
  body: string;
  /** Business-initiated (a notification), as opposed to a reply. */
  proactive?: boolean;
  notificationId?: string | null;
  sentByUserId?: string | null;
}

export type TickResult = 'idle' | 'sent' | 'failed' | 'deferred' | 'skipped' | 'waiting';

const TICK_MS = 3_000;
const LOCK_TTL_MS = 60_000;
const SWEEP_EVERY_MS = 60_000;

/**
 * The single, human-paced sender. Every outbound WhatsApp message is a row in
 * `whatsapp_messages`; one worker sends at most one per tick, and every
 * ban-avoidance rule (gap, caps, quiet hours, expiry) is applied here.
 */
@Injectable()
export class WhatsAppOutboxService {
  private readonly logger = new Logger(WhatsAppOutboxService.name);
  private running = false;
  private lastSweepAt = 0;
  /** Earliest moment the global gap allows the next send. */
  nextAllowedAt: Date | null = null;
  /** Overridable in tests. */
  rand: () => number = Math.random;
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms));

  constructor(
    private readonly prisma: PrismaService,
    private readonly provider: WhatsAppProvider,
    private readonly session: WhatsAppSessionService,
    private readonly config: WhatsAppConfigService,
    private readonly cronLock: CronLockService,
    @Inject(WHATSAPP_ENV) private readonly env: WhatsAppEnv,
  ) {}

  async enqueue(input: EnqueueInput, now: Date = new Date()): Promise<WhatsAppMessage> {
    const body = capMessage(input.body);
    const proactive = !!input.proactive;

    if (proactive && input.kind === 'NOTIFICATION') {
      const existing = await this.prisma.whatsAppMessage.findFirst({
        where: {
          conversationId: input.conversationId,
          status: 'QUEUED',
          proactive: true,
          kind: 'NOTIFICATION',
          createdAt: { gte: new Date(now.getTime() - COALESCE_WINDOW_MS) },
        },
        orderBy: { createdAt: 'desc' },
      });
      if (existing && canCoalesce(existing, now, body)) {
        return this.prisma.whatsAppMessage.update({
          where: { id: existing.id },
          data: { body: mergeBodies(existing.body, body) },
        });
      }
    }

    const message = await this.prisma.whatsAppMessage.create({
      data: {
        conversationId: input.conversationId,
        direction: 'OUT',
        kind: input.kind,
        body,
        status: 'QUEUED',
        proactive,
        notificationId: input.notificationId ?? null,
        sentByUserId: input.sentByUserId ?? null,
        sendAfter: proactive ? new Date(now.getTime() + NOTIFICATION_HOLD_MS) : now,
      },
    });
    await this.prisma.whatsAppConversation.update({
      where: { id: input.conversationId },
      data: { lastMessageAt: now },
    });
    return message;
  }

  @Interval(TICK_MS)
  async onInterval(): Promise<void> {
    if (!this.env.enabled || this.running) return;
    this.running = true;
    try {
      await this.cronLock.withLock('whatsapp-outbox', LOCK_TTL_MS, () => this.tick());
    } catch (err) {
      this.logger.error(`WhatsApp outbox tick failed: ${(err as Error).message}`);
    } finally {
      this.running = false;
    }
  }

  private async sweep(now: Date): Promise<void> {
    if (now.getTime() - this.lastSweepAt < SWEEP_EVERY_MS && this.lastSweepAt !== 0) return;
    this.lastSweepAt = now.getTime();
    await this.prisma.whatsAppMessage.updateMany({
      where: { status: 'QUEUED', proactive: true, createdAt: { lt: new Date(now.getTime() - PROACTIVE_TTL_MS) } },
      data: { status: 'SKIPPED', error: 'expired: proactive message older than 24h' },
    });
    await this.prisma.whatsAppConversation.updateMany({
      where: { mode: 'HUMAN', humanUntil: { lt: now } },
      data: { mode: 'BOT', humanUntil: null },
    });
  }

  /** One pass: pick the next due message and send, defer, skip or wait. */
  async tick(now: Date = new Date()): Promise<TickResult> {
    await this.sweep(now);

    const msg = await this.prisma.whatsAppMessage.findFirst({
      where: { status: 'QUEUED', direction: 'OUT', sendAfter: { lte: now } },
      // Replies before notifications, then oldest due first.
      orderBy: [{ proactive: 'asc' }, { sendAfter: 'asc' }, { createdAt: 'asc' }],
      include: { conversation: { select: { chatId: true } } },
    });
    if (!msg) return 'idle';

    const cfg = await this.config.get();
    const [sentLastMinute, proactiveToday, sessionWorking] = await Promise.all([
      this.prisma.whatsAppMessage.count({
        where: { status: 'SENT', sentAt: { gte: new Date(now.getTime() - 60_000) } },
      }),
      msg.proactive
        ? this.prisma.whatsAppMessage.count({
            where: { status: 'SENT', proactive: true, sentAt: { gte: startOfCairoDay(now) } },
          })
        : Promise.resolve(0),
      this.session.isWorking(),
    ]);

    const rand = this.rand();
    const quietWindow = await getQuietWindow(this.prisma);
    const decision = decideSend(msg, {
      now,
      quietWindow,
      sessionWorking,
      nextAllowedAt: this.nextAllowedAt,
      sentLastMinute,
      maxPerMinute: cfg.maxPerMinute,
      proactiveToday,
      dailyProactiveCap: cfg.dailyProactiveCap,
      notificationsEnabled: cfg.notificationsEnabled,
      rand,
    });

    switch (decision.action) {
      case 'wait':
        return 'waiting';
      case 'skip':
        await this.prisma.whatsAppMessage.update({
          where: { id: msg.id },
          data: { status: 'SKIPPED', error: decision.reason },
        });
        return 'skipped';
      case 'defer':
        await this.prisma.whatsAppMessage.update({ where: { id: msg.id }, data: { sendAfter: decision.until } });
        return 'deferred';
      case 'send':
        return this.send(msg, msg.conversation.chatId, now, rand);
    }
  }

  private async lastInboundWaId(conversationId: string): Promise<string | undefined> {
    const last = await this.prisma.whatsAppMessage.findFirst({
      where: { conversationId, direction: 'IN', waMessageId: { not: null } },
      orderBy: { createdAt: 'desc' },
      select: { waMessageId: true },
    });
    return last?.waMessageId ?? undefined;
  }

  private async bestEffort(what: string, fn: () => Promise<void>) {
    try {
      await fn();
    } catch (err) {
      this.logger.debug(`${what} failed: ${(err as Error).message}`);
    }
  }

  private async send(msg: WhatsAppMessage, chatId: string, now: Date, rand: number): Promise<TickResult> {
    const started = Date.now();
    try {
      // The Cloud API ties read receipts and typing to the inbound message id.
      const replyTo = msg.proactive ? undefined : await this.lastInboundWaId(msg.conversationId);
      if (replyTo) await this.bestEffort('startTyping', () => this.provider.startTyping(chatId, replyTo));
      await this.sleep(typingDelayMs(msg.body.length, rand));
      const sent = await this.provider.sendText(chatId, msg.body);
      await this.bestEffort('stopTyping', () => this.provider.stopTyping(chatId));

      const data = {
        status: 'SENT' as const,
        sentAt: new Date(now.getTime() + (Date.now() - started)),
        attempts: msg.attempts + 1,
        error: null,
        waMessageId: sent.id,
      };
      try {
        await this.prisma.whatsAppMessage.update({ where: { id: msg.id }, data });
      } catch {
        // An odd provider id must not turn a delivered message into a retry.
        await this.prisma.whatsAppMessage.update({ where: { id: msg.id }, data: { ...data, waMessageId: null } });
      }
      return 'sent';
    } catch (err) {
      await this.bestEffort('stopTyping', () => this.provider.stopTyping(chatId));
      const attempts = msg.attempts + 1;
      const error = (err as Error).message?.slice(0, 1000) || 'send failed';
      // Cloud API: free text outside the 24h window never goes through on a
      // retry. Park it; proactive notices that must arrive use templates.
      const final = attempts >= MAX_ATTEMPTS || err instanceof OutsideCustomerWindowError;
      await this.prisma.whatsAppMessage.update({
        where: { id: msg.id },
        data:
          final
            ? { status: 'FAILED', attempts, error }
            : { status: 'QUEUED', attempts, error, sendAfter: new Date(now.getTime() + retryBackoffMs(attempts)) },
      });
      this.logger.warn(`WhatsApp send ${msg.id} failed (attempt ${attempts}/${MAX_ATTEMPTS}): ${error}`);
      return 'failed';
    } finally {
      // Gap counts from the end of this attempt, success or not.
      this.nextAllowedAt = new Date(now.getTime() + (Date.now() - started) + globalGapMs(this.rand()));
    }
  }
}
