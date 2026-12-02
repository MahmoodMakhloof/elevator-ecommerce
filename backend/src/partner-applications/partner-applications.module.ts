import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { TradersModule } from '../traders/traders.module';
import { AdminPartnerApplicationsController, PartnerApplicationsController } from './partner-applications.controller';
import { PartnerApplicationsService } from './partner-applications.service';

@Module({
  imports: [NotificationsModule, TradersModule],
  controllers: [PartnerApplicationsController, AdminPartnerApplicationsController],
  providers: [PartnerApplicationsService],
})
export class PartnerApplicationsModule {}
