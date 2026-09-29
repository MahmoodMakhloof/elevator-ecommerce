import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { PricingEngineModule } from '../pricing-engine/pricing-engine.module';
import { CartSharesController } from './cart-shares.controller';
import { CartSharesService } from './cart-shares.service';

@Module({
  imports: [PrismaModule, PricingEngineModule],
  controllers: [CartSharesController],
  providers: [CartSharesService],
  exports: [CartSharesService],
})
export class CartSharesModule {}
