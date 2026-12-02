import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { OpenMarketAdminModule } from '../open-market/open-market-admin.module';
import { OpenMarketModule } from '../open-market/open-market.module';
import { MarketReportsService } from './reports.service';
import { AdminMarketReportsController, MarketReportsController } from './reports.controller';

/** Open-market reports and disputes (both sides report; admins resolve). */
@Module({
  imports: [PrismaModule, NotificationsModule, OpenMarketModule, OpenMarketAdminModule],
  controllers: [MarketReportsController, AdminMarketReportsController],
  providers: [MarketReportsService],
})
export class MarketReportsModule {}
