import { TraderReportService } from './trader-report.service';
import { TraderMonthlyReportScheduler } from './trader-report.scheduler';
import { GrowthModule } from '../growth/growth.module';
import { IntegrationCoreModule } from '../integration/integration-core.module';
import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { WhatsAppModule } from '../whatsapp/whatsapp.module';
import { OpenMarketService } from './open-market.service';
import { OpenMarketScheduler } from './open-market.scheduler';
import { PushService } from './push.service';
import { NotificationPushService } from './notification-push.service';
import { NotificationWhatsAppFallbackService } from './notification-whatsapp-fallback.service';
import { OpenMarketDispatcher } from './open-market.dispatcher';
import { UserThrottleGuard, userThrottleStorageProvider } from '../common/throttle/user-throttle.guard';
import { TraderLinkController } from './trader-link.controller';
import { TraderLinkService } from './trader-link.service';
import { ConciergeController } from './concierge.controller';
import { ConciergeService } from './concierge.service';
import { ConciergeOffersController } from './concierge-offers.controller';
import { ConciergeOffersService } from './concierge-offers.service';
import { ManagedMarketService } from './managed-market.service';
import { ManagedMarketAdminController } from './managed-market.controller';
import { PlatformChargesModule } from '../platform-charges/platform-charges.module';
import { SupplierTasksController } from './supplier-tasks.controller';
import { SupplierTasksService } from './supplier-tasks.service';
import { RequestTrackController } from './request-track.controller';
import { RequestTrackService } from './request-track.service';
import { MarketFilesService } from './market-files.service';
import { MarketInsightsService } from './market-insights.service';
import {
  DevicesController,
  MarketFileLinksController,
  MarketFilesController,
  OpenMarketAdminController,
  OpenMarketCustomerController,
  OpenMarketTraderController,
} from './open-market.controller';

/**
 * السوق المفتوح: part requests answered by traders' offers. Montra routes and
 * notifies (push first, WhatsApp templates as fallback) and stays out of the deal.
 */
@Module({
  imports: [PrismaModule, NotificationsModule, WhatsAppModule, GrowthModule, IntegrationCoreModule, PlatformChargesModule],
  controllers: [TraderLinkController, RequestTrackController, ConciergeController, ConciergeOffersController, ManagedMarketAdminController, SupplierTasksController, MarketFileLinksController, MarketFilesController, OpenMarketCustomerController, OpenMarketTraderController, OpenMarketAdminController, DevicesController],
  // NotificationPushService mirrors every user/trader notification to the apps as a push.
  // OpenMarketDispatcher sends the new-request notices off the request path (and the backfill).
  providers: [
    OpenMarketService,
    OpenMarketScheduler,
    OpenMarketDispatcher,
    MarketFilesService,
    MarketInsightsService,
    TraderLinkService,
    RequestTrackService,
    ConciergeService,
    SupplierTasksService,
    ConciergeOffersService,
    ManagedMarketService,
    TraderReportService,
    TraderMonthlyReportScheduler,
    PushService,
    NotificationPushService,
    // No-app customers: metadata.whatsappFallback → an approved WhatsApp template.
    NotificationWhatsAppFallbackService,
    UserThrottleGuard,
    userThrottleStorageProvider,
  ],
  // MarketFilesService: also the used market's private documents (inspection certificates).
  exports: [OpenMarketService, ManagedMarketService, OpenMarketDispatcher, PushService, MarketFilesService, MarketInsightsService, TraderReportService],
})
export class OpenMarketModule {}
