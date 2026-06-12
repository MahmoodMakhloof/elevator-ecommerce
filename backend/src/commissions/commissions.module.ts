import { Module } from '@nestjs/common';
import { CommissionService } from './commission.service';
import { CommissionInvoiceService } from './commission-invoice.service';
import { TraderLedgerService } from './trader-ledger.service';
import { CommissionCronService } from './commission-cron.service';
import { CommissionController } from './commission.controller';
import { TraderCommissionController } from './trader-commission.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { SettingsModule } from '../settings/settings.module';

@Module({
  imports: [PrismaModule, SettingsModule],
  controllers: [CommissionController, TraderCommissionController],
  providers: [
    CommissionService,
    CommissionInvoiceService,
    TraderLedgerService,
    CommissionCronService,
  ],
  exports: [CommissionService, CommissionInvoiceService, TraderLedgerService],
})
export class CommissionsModule {}
