import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { OpenMarketModule } from './open-market.module';
import { OpenMarketAdminService } from './open-market-admin.service';
import { OpenMarketKpisService } from './open-market-admin.kpis';
import { OpenMarketOpsController } from './open-market-admin.controller';

/** Admin operations on the open market (moderation, invites, re-dispatch, KPIs). */
@Module({
  imports: [PrismaModule, NotificationsModule, OpenMarketModule],
  controllers: [OpenMarketOpsController],
  providers: [OpenMarketAdminService, OpenMarketKpisService],
  exports: [OpenMarketAdminService],
})
export class OpenMarketAdminModule {}
