import { Module } from '@nestjs/common';
import { ShippingCostService } from './shipping-cost.service';
import { ShippingCostController } from './shipping-cost.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { SectionsModule } from '../sections/sections.module';

@Module({
  imports: [PrismaModule, SectionsModule],
  controllers: [ShippingCostController],
  providers: [ShippingCostService],
  exports: [ShippingCostService],
})
export class ShippingModule {}
