import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { WhatsAppModule } from '../whatsapp/whatsapp.module';
import { OpenMarketService } from './open-market.service';
import { OpenMarketScheduler } from './open-market.scheduler';
import { PushService } from './push.service';
import {
  DevicesController,
  OpenMarketAdminController,
  OpenMarketCustomerController,
  OpenMarketTraderController,
} from './open-market.controller';

/**
 * السوق المفتوح: part requests answered by traders' offers. Montra routes and
 * notifies (push first, WhatsApp templates as fallback) and stays out of the deal.
 */
@Module({
  imports: [PrismaModule, NotificationsModule, WhatsAppModule],
  controllers: [OpenMarketCustomerController, OpenMarketTraderController, OpenMarketAdminController, DevicesController],
  providers: [OpenMarketService, OpenMarketScheduler, PushService],
  exports: [OpenMarketService, PushService],
})
export class OpenMarketModule {}
