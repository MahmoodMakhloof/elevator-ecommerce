import { Module } from '@nestjs/common';
import { SupplierListingsService } from './supplier-listings.service';
import { SupplierListingsController } from './supplier-listings.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { ExcelModule } from '../excel/excel.module';

@Module({
  imports: [PrismaModule, ExcelModule],
  controllers: [SupplierListingsController],
  providers: [SupplierListingsService],
  exports: [SupplierListingsService],
})
export class SupplierListingsModule {}

