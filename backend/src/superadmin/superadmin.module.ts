import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { SuperadminController } from './superadmin.controller';
import { PurgeService } from './purge.service';
import { TraderPurgeTarget } from './targets/trader-purge.target';
import { UserPurgeTarget } from './targets/user-purge.target';
import { OrderPurgeTarget } from './targets/order-purge.target';

@Module({
  imports: [PrismaModule],
  controllers: [SuperadminController],
  providers: [PurgeService, TraderPurgeTarget, UserPurgeTarget, OrderPurgeTarget],
  exports: [PurgeService],
})
export class SuperadminModule {}
