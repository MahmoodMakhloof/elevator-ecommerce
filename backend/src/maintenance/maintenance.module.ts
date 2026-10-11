import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { MaintenanceService } from './maintenance.service';
import { MaintenanceAdminService } from './maintenance-admin.service';
import { MaintenanceNotifier } from './maintenance-notifier';
import { MaintenanceCronService } from './maintenance-cron.service';
import { MaintenanceController } from './maintenance.controller';
import { MaintenanceAdminController } from './maintenance-admin.controller';
import { UploadModule } from '../upload/upload.module';
import { FinancialDispositionsModule } from '../financial-dispositions/financial-dispositions.module';

@Module({
  imports: [PrismaModule, NotificationsModule, UploadModule, FinancialDispositionsModule],
  controllers: [MaintenanceController, MaintenanceAdminController],
  providers: [MaintenanceService, MaintenanceAdminService, MaintenanceNotifier, MaintenanceCronService],
  exports: [MaintenanceService],
})
export class MaintenanceModule {}
