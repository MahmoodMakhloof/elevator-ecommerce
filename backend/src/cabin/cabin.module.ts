import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { CommissionsModule } from '../commissions/commissions.module';
import { AuthModule } from '../auth/auth.module';
import { TradersModule } from '../traders/traders.module';
import { CabinPricingService } from './cabin-pricing.service';
import { CabinManufacturersAdminService } from './cabin-manufacturers-admin.service';
import { CabinCatalogService } from './cabin-catalog.service';
import { CabinDesignsService } from './cabin-designs.service';
import { CabinOrdersService } from './cabin-orders.service';
import { DepositEscrowService } from './deposit-escrow.service';
import { CabinPublicController } from './cabin-public.controller';
import { CabinClientController } from './cabin-client.controller';
import { CabinManufacturerController } from './cabin-manufacturer.controller';
import { CabinAdminController } from './cabin-admin.controller';

@Module({
  imports: [PrismaModule, CommissionsModule, AuthModule, TradersModule],
  controllers: [
    CabinPublicController,
    CabinClientController,
    CabinManufacturerController,
    CabinAdminController,
  ],
  providers: [
    CabinPricingService,
    CabinCatalogService,
    CabinManufacturersAdminService,
    CabinDesignsService,
    CabinOrdersService,
    DepositEscrowService,
  ],
  exports: [CabinPricingService, CabinOrdersService, DepositEscrowService],
})
export class CabinModule {}
