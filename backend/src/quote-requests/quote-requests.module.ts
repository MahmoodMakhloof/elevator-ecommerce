import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { WhatsAppModule } from '../whatsapp/whatsapp.module';
import { SettingsModule } from '../settings/settings.module';
import { AdminQuoteRequestsController, QuoteRequestsController } from './quote-requests.controller';
import { QuoteRequestsService } from './quote-requests.service';
import { QuoteToMarketService } from './quote-to-market.service';
import { OpenMarketModule } from '../open-market/open-market.module';

@Module({
  imports: [NotificationsModule, WhatsAppModule, SettingsModule, OpenMarketModule],
  controllers: [QuoteRequestsController, AdminQuoteRequestsController],
  providers: [QuoteRequestsService, QuoteToMarketService],
})
export class QuoteRequestsModule {}
