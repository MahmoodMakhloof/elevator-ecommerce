import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { SettingsModule } from '../settings/settings.module';
import { MaintenanceModule } from '../maintenance/maintenance.module';
import { ServiceRequestsService } from './service-requests.service';
import { ServiceRequestsAdminService } from './service-requests-admin.service';
import { ServiceCoverageService } from './service-coverage.service';
import { ServiceNotifier } from './service-notifier';
import { ServiceRequestsController } from './service-requests.controller';
import { ServiceRequestsAdminController } from './service-requests-admin.controller';
import { ServicesConfigController } from './services-config.controller';
import { UploadModule } from '../upload/upload.module';
import { FinancialDispositionsModule } from '../financial-dispositions/financial-dispositions.module';

@Module({
  imports: [PrismaModule, NotificationsModule, SettingsModule, MaintenanceModule, UploadModule, FinancialDispositionsModule],
  controllers: [ServicesConfigController, ServiceRequestsController, ServiceRequestsAdminController],
  providers: [ServiceRequestsService, ServiceRequestsAdminService, ServiceCoverageService, ServiceNotifier],
})
export class ServiceRequestsModule {}
