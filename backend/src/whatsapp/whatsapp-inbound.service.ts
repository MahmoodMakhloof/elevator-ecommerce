import { Inject, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { WhatsAppProvider } from './providers/whatsapp.provider';
import { WhatsAppSessionService } from './whatsapp-session.service';
import { WhatsAppConfigService } from './whatsapp-config.service';
import { WhatsAppLinkService } from './whatsapp-link.service';
import { WhatsAppBotService } from './whatsapp-bot.service';
import { WhatsAppOutboxService } from './whatsapp-outbox.service';
import { WhatsAppInboxService } from './whatsapp-inbox.service';
import { WHATSAPP_ENV, WhatsAppEnv } from './whatsapp.env';
import { extractLinkCode, isHandoffRequest, isOptOut, isSupportedChat } from './commands';
import { ADMIN_TEXT, WA_TEXT } from './texts';

export type InboundOutcome =
  | 'ignored'
  | 'duplicate'
  | 'linked'
  | 'link-invalid'
  | 'link-locked'
  | 'opted-out'
  | 'human'
  | 'handoff'
  | 'bot-disabled'
  | 'media'
  | 'bot';

const MEDIA_NOTICE_WINDOW_MS = 3_600_000;

/** Same bound as a web chat turn (ChatTurnDto.text): nothing longer reaches the DB or the LLM. */
export const WA_INBOUND_MAX_CHARS = 2000;

/** Cut to `max` UTF-16 units without leaving half a surrogate pair at the end. */
function truncateText(s: string, max: number): string {
  if (s.length <= max) return s;
  let cut = s.slice(0, max);
  const last = cut.charCodeAt(cut.length - 1);
  if (last >= 0xd800 && last <= 0xdbff) cut = cut.slice(0, -1);
  return cut;
}

const isUniqueViolation = (e: unknown) => (e as { code?: string })?.code === 'P2002';

function messageId(p: any): string | null {
  const id = p?.id;
  if (typeof id === 'string' && id) return id;
  if (id && typeof id._serialized === 'string') return id._serialized;
  return null;
}

function pushNameOf(p: any): string | null {
  const d = p?._data ?? {};
  const name = d.Info?.PushName ?? d.pushName ?? d.notifyName ?? d.PushName ?? null;
  return typeof name === 'string' && name.trim() ? name.trim().slice(0, 100) : null;
}

/**
 * Routes each inbound WhatsApp message. Order matters:
 * (1) link / opt-out commands, (2) HUMAN mode → alert admin and stay silent,
 * (3) handoff keywords → HUMAN + ack, (4) the AI bot.
 */
@Injectable()
export class WhatsAppInboundService {
  private readonly logger = new Logger(WhatsAppInboundService.name);
  /** Per-chat serial queue: two quick messages never race each other. */
  private readonly chains = new Map<string, Promise<void>>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly provider: WhatsAppProvider,
    private readonly session: WhatsAppSessionService,
    private readonly config: WhatsAppConfigService,
    private readonly link: WhatsAppLinkService,
    private readonly bot: WhatsAppBotService,
    private readonly outbox: WhatsAppOutboxService,
    private readonly inbox: WhatsAppInboxService,
    @Inject(WHATSAPP_ENV) private readonly env: WhatsAppEnv,
  ) {}

  /** Accepts a verified webhook body; schedules work and resolves at once. */
  async handleWebhook(body: any): Promise<void> {
    try {
      if (!this.env.enabled || !body || typeof body !== 'object') return;
      if (body.session && body.session !== this.env.session) return;

      if (body.event === 'session.status') {
        this.session.markStatus(body.payload?.status);
        return;
      }
      if (body.event !== 'message' || !body.payload) return;

      const payload = body.payload;
      const key = typeof payload.from === 'string' ? payload.from : '_';
      const prev = this.chains.get(key) ?? Promise.resolve();
      const next = prev
        .then(() => this.processMessage(payload))
        .then(
          () => undefined,
          (err) => this.logger.error(`WhatsApp inbound failed: ${(err as Error).message}`),
        );
      this.chains.set(key, next);
      next.then(() => {
        if (this.chains.get(key) === next) this.chains.delete(key);
      });
    } catch (err) {
      this.logger.error(`WhatsApp webhook dispatch failed: ${(err as Error).message}`);
    }
  }

  /** Waits for all scheduled inbound work (tests, shutdown). */
  async drain(): Promise<void> {
    while (this.chains.size) await Promise.all(Array.from(this.chains.values()));
  }

  async processMessage(p: any, now: Date = new Date()): Promise<InboundOutcome> {
    if (!p || p.fromMe) return 'ignored';
    const chatId: string = p.from;
    if (!isSupportedChat(chatId)) return 'ignored';

    const text = truncateText(typeof p.body === 'string' ? p.body.trim() : '', WA_INBOUND_MAX_CHARS);
    const isMedia = !!p.hasMedia && !text;
    if (!text && !isMedia) return 'ignored';

    const waId = messageId(p);
    if (waId && (await this.prisma.whatsAppMessage.findUnique({ where: { waMessageId: waId } }))) {
      return 'duplicate';
    }

    // ── conversation ──
    const displayName = pushNameOf(p);
    const existing = await this.prisma.whatsAppConversation.findUnique({ where: { chatId } });
    let phone: string | null = existing?.phone ?? null;
    if (!phone) phone = await this.provider.resolvePhone(chatId).catch(() => null);
    const conv = await this.prisma.whatsAppConversation.upsert({
      where: { chatId },
      create: { chatId, phone, displayName },
      update: {
        ...(displayName ? { displayName } : {}),
        ...(existing && !existing.phone && phone ? { phone } : {}),
      },
    });
    const prevUnread = conv.unread ?? 0;

    try {
      await this.prisma.whatsAppMessage.create({
        data: {
          conversationId: conv.id,
          direction: 'IN',
          kind: 'CUSTOMER',
          body: text || WA_TEXT.mediaPlaceholder,
          status: 'RECEIVED',
          waMessageId: waId,
          sentAt: now,
        },
      });
    } catch (err) {
      if (isUniqueViolation(err)) return 'duplicate';
      throw err;
    }
    await this.prisma.whatsAppConversation.update({
      where: { id: conv.id },
      data: { unread: { increment: 1 }, lastInboundAt: now, lastMessageAt: now },
    });

    const ref = { id: conv.id, chatId, phone: conv.phone ?? phone, displayName: conv.displayName ?? displayName };
    const reply = (body: string) => this.outbox.enqueue({ conversationId: conv.id, kind: 'SYSTEM', body }, now);

    // (1) commands
    const code = extractLinkCode(text);
    if (code) {
      const res = await this.link.linkByCode({ conversationId: conv.id, chatId, phone: ref.phone ?? null }, code, now);
      if (res.ok) {
        await reply('companyName' in res ? WA_TEXT.linkConfirmed(res.companyName) : WA_TEXT.customerLinkConfirmed(res.customerName));
        return 'linked';
      }
      if ('locked' in res && res.locked) {
        await reply(WA_TEXT.linkLocked);
        return 'link-locked';
      }
      await reply(WA_TEXT.linkInvalid);
      return 'link-invalid';
    }
    if (isOptOut(text)) {
      // Opt out of both roles at once; the trader wording wins when both apply.
      const trader = await this.link.optOut(chatId);
      const customer = await this.link.optOutCustomer(chatId);
      if (trader || customer) {
        await reply(trader ? WA_TEXT.optOutAck : WA_TEXT.customerOptOutAck);
        return 'opted-out';
      }
    }

    // (2) a human owns the conversation
    if (conv.mode === 'HUMAN') {
      if (!conv.humanUntil || new Date(conv.humanUntil).getTime() > now.getTime()) {
        if (prevUnread === 0) await this.inbox.notifyAdmin(ref, ADMIN_TEXT.needsReplyTitle, text || WA_TEXT.mediaPlaceholder);
        return 'human';
      }
      await this.prisma.whatsAppConversation.update({
        where: { id: conv.id },
        data: { mode: 'BOT', humanUntil: null },
      });
    }

    // (3) the customer asks for a person
    if (isHandoffRequest(text)) {
      await this.inbox.handoff(ref, WA_TEXT.handoffAck, ADMIN_TEXT.handoffTitle, text, now);
      return 'handoff';
    }

    // (4) the bot
    const cfg = await this.config.get();
    if (!cfg.botEnabled) {
      if (prevUnread === 0) await this.inbox.notifyAdmin(ref, ADMIN_TEXT.needsReplyTitle, text || WA_TEXT.mediaPlaceholder);
      return 'bot-disabled';
    }

    if (isMedia) {
      const recentNotice = await this.prisma.whatsAppMessage.findFirst({
        where: {
          conversationId: conv.id,
          direction: 'OUT',
          kind: 'SYSTEM',
          body: WA_TEXT.mediaTextOnly,
          createdAt: { gte: new Date(now.getTime() - MEDIA_NOTICE_WINDOW_MS) },
        },
        select: { id: true },
      });
      if (!recentNotice) await reply(WA_TEXT.mediaTextOnly);
      return 'media';
    }

    await this.bot.reply(ref, now);
    return 'bot';
  }
}
