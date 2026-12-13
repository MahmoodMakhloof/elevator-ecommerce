import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { MonetizationController } from './monetization.controller';
import { MonetizationService } from './monetization.service';

/** «جاهزية الربح»: gates and the opening order for the profit switches (docs/MONEY.md §4). */
@Module({
  imports: [PrismaModule],
  controllers: [MonetizationController],
  providers: [MonetizationService],
  exports: [MonetizationService],
})
export class MonetizationModule {}
