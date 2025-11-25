import { Module } from '@nestjs/common';
import { InternalService } from './internal.service';
import { InternalController } from './internal.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { PricingEngineModule } from '../pricing-engine/pricing-engine.module';

@Module({
  imports: [PrismaModule, PricingEngineModule],
  controllers: [InternalController],
  providers: [InternalService],
  exports: [InternalService],
})
export class InternalModule {}

