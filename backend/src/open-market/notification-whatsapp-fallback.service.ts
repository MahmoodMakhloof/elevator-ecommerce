import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreatedNotification, onNotificationCreated } from '../notifications/notification-events';
import { fallbackSpecOf } from '../notifications/whatsapp-fallback';
import { WhatsAppProvider } from '../whatsapp/providers/whatsapp.provider';
import { WHATSAPP_ENV, WhatsAppEnv } from '../whatsapp/whatsapp.env';
import { whatsappLang } from '../i18n/i18n';
import { chatIdFor } from './open-market.util';

/**
 * The no-app fallback (notifications/whatsapp-fallback.ts): a customer
 * notification that carries `metadata.whatsappFallback` is also sent as that
 * approved WhatsApp utility template — only when the user has no push device
 * (the push mirror reaches everyone else) and only when WhatsApp is enabled.
 * Fire-and-forget: never throws into the write path.
 */
@Injectable()
export class NotificationWhatsAppFallbackService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(NotificationWhatsAppFallbackService.name);
  private unsubscribe: (() => void) | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly whatsapp: WhatsAppProvider,
    @Inject(WHATSAPP_ENV) private readonly env: WhatsAppEnv,
  ) {}

  onModuleInit() {
    this.unsubscribe = onNotificationCreated((n) => this.onNotification(n));
  }

  onModuleDestroy() {
    this.unsubscribe?.();
    this.unsubscribe = null;
  }

  onNotification(n: CreatedNotification | null | undefined): void {
    try {
      if (!n?.userId || !fallbackSpecOf(n.metadata)) return;
      this.handle(n).catch((err) => this.logger.warn(`WhatsApp fallback for ${n.id} failed: ${(err as Error).message}`));
    } catch {
      // never propagate
    }
  }

  /** Returns whether a template was sent. */
  async handle(n: CreatedNotification): Promise<boolean> {
    const spec = fallbackSpecOf(n?.metadata);
    if (!spec || !n.userId || !this.env.enabled) return false;
    const devices = await this.prisma.deviceToken.count({ where: { userId: n.userId } });
    if (devices > 0) return false;
    const user = await this.prisma.user.findUnique({
      where: { id: n.userId },
      select: { loginPhone: true, phone: true, locale: true, isActive: true, anonymizedAt: true, role: true, whatsappNotify: true, whatsappChatId: true },
    });
    if (!user || !user.isActive || user.anonymizedAt || user.role === 'ADMIN' || user.role === 'FINANCE') return false;
    if (spec.skipIfLinked && user.whatsappNotify && user.whatsappChatId) return false;
    const chatId = chatIdFor(user.loginPhone, user.phone);
    if (!chatId) return false;
    await this.whatsapp.sendTemplate(chatId, {
      name: spec.template,
      params: spec.params,
      buttonParam: spec.button,
      lang: whatsappLang(user.locale),
    });
    return true;
  }
}
