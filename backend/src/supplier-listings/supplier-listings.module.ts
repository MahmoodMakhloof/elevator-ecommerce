import { Module } from '@nestjs/common';
import { SupplierListingsService } from './supplier-listings.service';
import { SupplierListingsController } from './supplier-listings.controller';
import { PriceGuardService } from './price-guard.service';
import { PrismaModule } from '../prisma/prisma.module';
import { ExcelModule } from '../excel/excel.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [PrismaModule, ExcelModule, NotificationsModule],
  controllers: [SupplierListingsController],
  providers: [SupplierListingsService, PriceGuardService],
  exports: [SupplierListingsService, PriceGuardService],
})
export class SupplierListingsModule {}
