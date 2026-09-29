import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ChatModule } from '../chat/chat.module';
import { WHATSAPP_ENV, readWhatsAppEnv } from './whatsapp.env';
import { WhatsAppProvider } from './providers/whatsapp.provider';
import { WahaProvider } from './providers/waha.provider';
import { WhatsAppSessionService } from './whatsapp-session.service';
import { WhatsAppConfigService } from './whatsapp-config.service';
import { WhatsAppOutboxService } from './whatsapp-outbox.service';
import { WhatsAppInboxService } from './whatsapp-inbox.service';
import { WhatsAppLinkService } from './whatsapp-link.service';
import { WhatsAppBotService } from './whatsapp-bot.service';
import { WhatsAppMemoryService } from './whatsapp-memory.service';
import { WhatsAppInboundService } from './whatsapp-inbound.service';
import { WhatsAppNotifierService } from './whatsapp-notifier.service';
import { WhatsAppAdminService } from './whatsapp-admin.service';
import { WhatsAppWebhookController } from './whatsapp-webhook.controller';
import { WhatsAppAdminController } from './whatsapp-admin.controller';
import { WhatsAppTraderController } from './whatsapp-trader.controller';

/**
 * WhatsApp channel (AI customer support + opt-in trader notifications).
 * Dormant unless WHATSAPP_ENABLED=true: webhook 404s, the outbox never ticks,
 * the notifier ignores everything. Needs no env vars to boot.
 */
@Module({
  imports: [PrismaModule, NotificationsModule, ChatModule],
  controllers: [WhatsAppWebhookController, WhatsAppAdminController, WhatsAppTraderController],
  providers: [
    { provide: WHATSAPP_ENV, useFactory: () => readWhatsAppEnv() },
    { provide: WhatsAppProvider, useClass: WahaProvider },
    WhatsAppSessionService,
    WhatsAppConfigService,
    WhatsAppOutboxService,
    WhatsAppInboxService,
    WhatsAppLinkService,
    WhatsAppBotService,
    WhatsAppMemoryService,
    WhatsAppInboundService,
    WhatsAppNotifierService,
    WhatsAppAdminService,
  ],
  // Other modules queue proactive customer messages (e.g. review requests)
  // through the one outbox so every pacing/quiet-hours rule still applies.
  exports: [WHATSAPP_ENV, WhatsAppOutboxService, WhatsAppConfigService],
})
export class WhatsAppModule {}
