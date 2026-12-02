import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { ClientItemsModule } from '../client-items/client-items.module';
import { OpenMarketModule } from '../open-market/open-market.module';
import { UserThrottleGuard, userThrottleStorageProvider } from '../common/throttle/user-throttle.guard';
import { UsedAdminController, UsedMarketController, UsedPublicController } from './used-market.controller';
import { UsedMarketService } from './used-market.service';
import { UsedWantedService } from './used-wanted.service';
import { UsedAdminService } from './used-admin.service';
import { UsedMarketScheduler } from './used-market.scheduler';
import { UsedStoreLinkService } from './used-store-link.service';

/**
 * سوق المستعمل (docs/USED_MARKET.md): classifieds for used elevator equipment
 * and surplus stock. Reuses the open market's private files (MarketFilesService:
 * inspection certificates), contact masking, media allow-list and rating rules.
 * Pushes go through the central NotificationPushService mirror (data.screen:
 * used-listing, used-wanted, used-contacts).
 */
@Module({
  imports: [PrismaModule, OpenMarketModule, ClientItemsModule],
  controllers: [UsedPublicController, UsedMarketController, UsedAdminController],
  providers: [UsedMarketService, UsedWantedService, UsedAdminService, UsedStoreLinkService, UsedMarketScheduler, UserThrottleGuard, userThrottleStorageProvider],
  // UsedWantedService: «أقبل قطع مستعملة» on open-market requests reuses the wanted-ad matching.
  exports: [UsedMarketService, UsedWantedService],
})
export class UsedMarketModule {}
