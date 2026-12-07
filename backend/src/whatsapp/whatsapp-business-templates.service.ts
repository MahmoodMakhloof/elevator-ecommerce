import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreatedNotification, onNotificationCreated } from '../notifications/notification-events';
import { WhatsAppProvider } from './providers/whatsapp.provider';
import { WHATSAPP_ENV, WhatsAppEnv } from './whatsapp.env';
import { businessTemplateFor, templateName } from './business-templates';
import { chatIdFor } from '../open-market/open-market.util';
import { whatsappLang } from '../i18n/i18n';

/**
 * Sends the business WhatsApp templates (business-templates.ts) for trader
 * notices that map to one: store order assigned, cabin offer, dues due,
 * partner approved. Only when WhatsApp is enabled AND the template's env var
 * names an approved template; to the business's WhatsApp number (falls back
 * to its login phone). Fire-and-forget: never fails the notice write.
 */
@Injectable()
export class WhatsAppBusinessTemplatesService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(WhatsAppBusinessTemplatesService.name);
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
      if (!this.env.enabled || !n?.traderId) return;
      this.handle(n).catch((err) => this.logger.warn(`Business template for ${n.id} failed: ${(err as Error).message}`));
    } catch {
      // never propagate
    }
  }

  /** Returns the template name sent, or null. */
  async handle(n: CreatedNotification, now = new Date(), envVars: Record<string, string | undefined> = process.env): Promise<string | null> {
    if (!this.env.enabled || !n?.traderId) return null;
    const call = businessTemplateFor(n, now);
    if (!call) return null;
    const name = templateName(call.key, envVars);
    if (!name) return null;
    const trader = await this.prisma.traderProfile.findUnique({
      where: { id: n.traderId },
      select: { whatsappPhone: true, phone: true, user: { select: { loginPhone: true, locale: true } } },
    });
    const chatId = chatIdFor(trader?.whatsappPhone, trader?.user?.loginPhone, trader?.phone);
    if (!chatId) return null;
    await this.whatsapp.sendTemplate(chatId, {
      name,
      params: call.params,
      buttonParam: call.buttonParam,
      lang: whatsappLang(trader?.user?.locale),
    });
    return name;
  }
}
