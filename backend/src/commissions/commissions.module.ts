import { Module } from '@nestjs/common';
import { CommissionService } from './commission.service';
import { CommissionInvoiceService } from './commission-invoice.service';
import { TraderLedgerService } from './trader-ledger.service';
import { CommissionCronService } from './commission-cron.service';
import { AccrualReconciliationCronService } from './accrual-reconciliation-cron.service';
import { CommissionController } from './commission.controller';
import { TraderCommissionController } from './trader-commission.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { SettingsModule } from '../settings/settings.module';
import { UploadModule } from '../upload/upload.module';
import { CommissionPaymentsService } from './commission-payments.service';
import { CommissionPaymentsAdminController } from './commission-payments.controller';

@Module({
  imports: [PrismaModule, SettingsModule, UploadModule],
  controllers: [CommissionController, TraderCommissionController, CommissionPaymentsAdminController],
  providers: [
    CommissionService,
    CommissionInvoiceService,
    TraderLedgerService,
    CommissionCronService,
    AccrualReconciliationCronService,
    CommissionPaymentsService,
  ],
  exports: [CommissionService, CommissionInvoiceService, TraderLedgerService],
})
export class CommissionsModule {}
