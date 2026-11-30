import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { WhatsAppModule } from '../whatsapp/whatsapp.module';
import { OpenMarketService } from './open-market.service';
import { OpenMarketScheduler } from './open-market.scheduler';
import { PushService } from './push.service';
import { NotificationPushService } from './notification-push.service';
import { OpenMarketDispatcher } from './open-market.dispatcher';
import { UserThrottleGuard, userThrottleStorageProvider } from '../common/throttle/user-throttle.guard';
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
  // NotificationPushService mirrors every user/trader notification to the apps as a push.
  // OpenMarketDispatcher sends the new-request notices off the request path (and the backfill).
  providers: [
    OpenMarketService,
    OpenMarketScheduler,
    OpenMarketDispatcher,
    PushService,
    NotificationPushService,
    UserThrottleGuard,
    userThrottleStorageProvider,
  ],
  exports: [OpenMarketService, OpenMarketDispatcher, PushService],
})
export class OpenMarketModule {}
