import { Module } from '@nestjs/common';
import { ShippingCostService } from './shipping-cost.service';
import { ShippingCostController } from './shipping-cost.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { SectionsModule } from '../sections/sections.module';
import { PricingEngineModule } from '../pricing-engine/pricing-engine.module';
import { ShippingEstimateService } from './shipping-estimate.service';

@Module({
  imports: [PrismaModule, SectionsModule, PricingEngineModule],
  controllers: [ShippingCostController],
  providers: [ShippingCostService, ShippingEstimateService],
  exports: [ShippingCostService, ShippingEstimateService],
})
export class ShippingModule {}
