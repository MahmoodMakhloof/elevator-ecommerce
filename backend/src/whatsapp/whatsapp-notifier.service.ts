import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreatedNotification, onNotificationCreated } from '../notifications/notification-events';
import { WhatsAppConfigService } from './whatsapp-config.service';
import { WhatsAppOutboxService } from './whatsapp-outbox.service';
import { WHATSAPP_ENV, WhatsAppEnv } from './whatsapp.env';
import { formatNotification } from './format';

/**
 * Mirrors trader notifications to WhatsApp for traders who opted in.
 * Hooked to every created notification; can never fail the write that
 * triggered it.
 */
@Injectable()
export class WhatsAppNotifierService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(WhatsAppNotifierService.name);
  private unsubscribe: (() => void) | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: WhatsAppConfigService,
    private readonly outbox: WhatsAppOutboxService,
    @Inject(WHATSAPP_ENV) private readonly env: WhatsAppEnv,
  ) {}

  onModuleInit() {
    this.unsubscribe = onNotificationCreated((n) => this.onNotification(n));
  }

  onModuleDestroy() {
    this.unsubscribe?.();
    this.unsubscribe = null;
  }

  /** Fire-and-forget entry point; returns immediately, never throws. */
  onNotification(n: CreatedNotification | null | undefined): void {
    try {
      if (!this.env.enabled || !n?.traderId) return;
      this.handle(n).catch((err) =>
        this.logger.warn(`WhatsApp notification ${n.id} not queued: ${(err as Error).message}`),
      );
    } catch {
      // never propagate
    }
  }

  /** Returns whether a WhatsApp message was queued. */
  async handle(n: CreatedNotification, now: Date = new Date()): Promise<boolean> {
    if (!this.env.enabled || !n?.traderId) return false;

    const cfg = await this.config.get();
    if (!cfg.notificationsEnabled) return false;

    const trader = await this.prisma.traderProfile.findUnique({
      where: { id: n.traderId },
      select: { whatsappChatId: true, whatsappNotify: true },
    });
    if (!trader?.whatsappNotify || !trader.whatsappChatId) return false;

    // Never cold-message: only a chat that has written to us can be notified.
    const conv = await this.prisma.whatsAppConversation.findUnique({
      where: { chatId: trader.whatsappChatId },
      select: { id: true, lastInboundAt: true },
    });
    if (!conv?.lastInboundAt) return false;

    await this.outbox.enqueue(
      {
        conversationId: conv.id,
        kind: 'NOTIFICATION',
        body: formatNotification(n, this.env.traderUrl),
        proactive: true,
        notificationId: n.id,
      },
      now,
    );
    return true;
  }
}
