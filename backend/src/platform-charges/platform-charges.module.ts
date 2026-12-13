import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { WalletModule } from '../wallet/wallet.module';
import { UploadModule } from '../upload/upload.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { PlatformChargeIssuerService } from './platform-charge-issuer.service';
import { PlatformChargesAdminController, PlatformChargesController } from './platform-charges.controller';
import { PlatformChargesScheduler } from './platform-charges.scheduler';
import { PlatformChargesService } from './platform-charges.service';

/** «المورّد يدفع لمونترا»: invoices, receipts, confirmation, entitlements (docs/MONEY.md §3). */
@Module({
  imports: [PrismaModule, WalletModule, UploadModule, NotificationsModule],
  controllers: [PlatformChargesController, PlatformChargesAdminController],
  providers: [PlatformChargesService, PlatformChargeIssuerService, PlatformChargesScheduler],
  exports: [PlatformChargesService, PlatformChargeIssuerService],
})
export class PlatformChargesModule {}
