import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AdminAnalyticsController, AnalyticsService } from './analytics.service';
import { AttributionService } from './attribution.service';
import { AdminGrowthQrController, PublicGrowthController } from './growth-qr.controller';
import { AdminGrowthKpisController } from './growth-kpis.controller';
import { GrowthKpisService } from './growth-kpis.service';
import { AdminSearchConsoleController } from './search-console.controller';
import { SearchConsoleService } from './search-console.service';
import { GrowthQrService } from './growth-qr.service';
import { IndexNowService } from './indexnow.service';
import { MetaCapiService } from './meta-capi.service';
import { PublicRequestController } from './public-request.controller';

/** Growth: request share links, QR stickers, source attribution, Meta Conversions API, Search Console, IndexNow. */
@Module({
  imports: [PrismaModule],
  controllers: [PublicRequestController, AdminGrowthQrController, AdminGrowthKpisController, AdminSearchConsoleController, AdminAnalyticsController, PublicGrowthController],
  providers: [AttributionService, MetaCapiService, GrowthQrService, GrowthKpisService, SearchConsoleService, AnalyticsService, IndexNowService],
  exports: [AttributionService, MetaCapiService],
})
export class GrowthModule {}
