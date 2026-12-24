import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { ActivityLogsModule } from '../activity-logs/activity-logs.module';
import { SuperadminController } from './superadmin.controller';
import { PurgeService } from './purge.service';
import { LeftoversService } from './leftovers.service';
import { AdminAccountsService } from './admin-accounts.service';
import { TraderPurgeTarget } from './targets/trader-purge.target';
import { UserPurgeTarget } from './targets/user-purge.target';
import { OrderPurgeTarget } from './targets/order-purge.target';

@Module({
  imports: [PrismaModule, ActivityLogsModule, AuthModule],
  controllers: [SuperadminController],
  providers: [PurgeService, LeftoversService, AdminAccountsService, TraderPurgeTarget, UserPurgeTarget, OrderPurgeTarget],
  exports: [PurgeService],
})
export class SuperadminModule {}
