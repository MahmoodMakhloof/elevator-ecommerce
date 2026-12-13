import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { WalletModule } from '../wallet/wallet.module';
import { UploadModule } from '../upload/upload.module';
import { ClientItemsModule } from '../client-items/client-items.module';
import { UsedMarketModule } from '../used-market/used-market.module';
import { UserThrottleGuard, userThrottleStorageProvider } from '../common/throttle/user-throttle.guard';
import { OpenMarketModule } from './open-market.module';
import { IntegrationCoreModule } from '../integration/integration-core.module';
import { MarketDealsService } from './market-deals.service';
import { MarketSubscriptionsService } from './market-subscriptions.service';
import { MarketFeaturedService } from './market-featured.service';
import { MarketAlternativesService } from './market-alternatives.service';
import { MarketPriceIntelService } from './market-price-intel.service';
import { MarketCompleteScheduler } from './market-complete.scheduler';
import { MarketCompleteAdminController, MarketCompleteCustomerController, MarketCompleteTraderController } from './market-complete.controller';
import { ChatMarketModule } from '../chat/chat-market.module';

/**
 * Open & used market completeness (docs/OPEN_MARKET.md, docs/USED_MARKET.md):
 * deal confirmation (GMV/conversion, «صفقة مؤكدة»), alternatives and the store
 * link, «أقبل قطع مستعملة», the trader profit switch (plans + subscriptions)
 * and price intelligence. A module of its own so OpenMarketModule does not
 * import the used market or the store (no cycles).
 */
@Module({
  imports: [PrismaModule, NotificationsModule, WalletModule, UploadModule, ClientItemsModule, OpenMarketModule, UsedMarketModule, ChatMarketModule, IntegrationCoreModule],
  controllers: [MarketCompleteCustomerController, MarketCompleteTraderController, MarketCompleteAdminController],
  providers: [
    MarketDealsService,
    MarketSubscriptionsService,
    MarketFeaturedService,
    MarketAlternativesService,
    MarketPriceIntelService,
    MarketCompleteScheduler,
    UserThrottleGuard,
    userThrottleStorageProvider,
  ],
  exports: [MarketDealsService, MarketAlternativesService],
})
export class MarketCompleteModule {}
