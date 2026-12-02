import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { WalletModule } from '../wallet/wallet.module';
import { UploadModule } from '../upload/upload.module';
import { UserThrottleGuard, userThrottleStorageProvider } from '../common/throttle/user-throttle.guard';
import { TendersService } from './tenders.service';
import { TendersAdminService } from './tenders-admin.service';
import { TenderFilesService } from './tender-files.service';
import { TenderPaymentsService } from './tender-payments.service';
import { TendersScheduler } from './tenders.scheduler';
import {
  TenderFilesController,
  TendersAdminController,
  TendersBidderController,
  TendersCustomerController,
} from './tenders.controller';

/**
 * مناقصات (docs/TENDERS.md). Exports TendersService (createDraft: the BOM tool's
 * «حوّلها لمناقصة») and TenderFilesService (storeBuffer: attach the exported Excel).
 * Pushes go through the central NotificationPushService mirror (OpenMarketModule).
 */
@Module({
  imports: [PrismaModule, WalletModule, UploadModule],
  controllers: [TendersCustomerController, TendersBidderController, TenderFilesController, TendersAdminController],
  providers: [
    TendersService,
    TendersAdminService,
    TenderFilesService,
    TenderPaymentsService,
    TendersScheduler,
    UserThrottleGuard,
    userThrottleStorageProvider,
  ],
  exports: [TendersService, TenderFilesService],
})
export class TendersModule {}
