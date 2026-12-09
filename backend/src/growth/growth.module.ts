import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AttributionService } from './attribution.service';
import { AdminGrowthQrController, PublicGrowthController } from './growth-qr.controller';
import { GrowthQrService } from './growth-qr.service';
import { MetaCapiService } from './meta-capi.service';
import { PublicRequestController } from './public-request.controller';

/** Growth: request share links, QR stickers, source attribution, Meta Conversions API. */
@Module({
  imports: [PrismaModule],
  controllers: [PublicRequestController, AdminGrowthQrController, PublicGrowthController],
  providers: [AttributionService, MetaCapiService, GrowthQrService],
  exports: [AttributionService, MetaCapiService],
})
export class GrowthModule {}
