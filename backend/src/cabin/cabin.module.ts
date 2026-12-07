import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { CommissionsModule } from '../commissions/commissions.module';
import { AuthModule } from '../auth/auth.module';
import { TradersModule } from '../traders/traders.module';
import { CabinPricingService } from './cabin-pricing.service';
import { CabinMarketPricingService } from './cabin-market-pricing.service';
import { CabinStandardCatalogService } from './cabin-standard-catalog.service';
import { CabinAssignmentService } from './cabin-assignment.service';
import { CabinPaymentExpiryService } from './cabin-payment-expiry.service';
import { CabinAssignmentCronService } from './cabin-assignment-cron.service';
import { CabinManufacturersAdminService } from './cabin-manufacturers-admin.service';
import { CabinCatalogService } from './cabin-catalog.service';
import { CabinDesignsService } from './cabin-designs.service';
import { CabinOrdersService } from './cabin-orders.service';
import { DepositEscrowService } from './deposit-escrow.service';
import { CabinPublicController } from './cabin-public.controller';
import { CabinClientController } from './cabin-client.controller';
import { CabinManufacturerController } from './cabin-manufacturer.controller';
import { CabinAdminController } from './cabin-admin.controller';
import { StudioSessionController } from './studio-session.controller';
import { UploadModule } from '../upload/upload.module';
import { WalletModule } from '../wallet/wallet.module';
import { TendersModule } from '../tenders/tenders.module';
import { CabinCommerceService } from './cabin-commerce.service';

@Module({
  imports: [PrismaModule, CommissionsModule, AuthModule, TradersModule, UploadModule, WalletModule, TendersModule],
  controllers: [
    CabinPublicController,
    CabinClientController,
    CabinManufacturerController,
    CabinAdminController,
    StudioSessionController,
  ],
  providers: [
    CabinPricingService,
    CabinMarketPricingService,
    CabinStandardCatalogService,
    CabinAssignmentService,
    CabinAssignmentCronService,
    // Unpaid deposits: 24 h / 3 h reminders, then expiry (cabin.depositHoldHours).
    CabinPaymentExpiryService,
    CabinCatalogService,
    CabinManufacturersAdminService,
    CabinDesignsService,
    CabinOrdersService,
    DepositEscrowService,
    CabinCommerceService,
  ],
  exports: [
    CabinPricingService,
    CabinMarketPricingService,
    CabinStandardCatalogService,
    CabinAssignmentService,
    CabinOrdersService,
    DepositEscrowService,
  ],
})
export class CabinModule {}
