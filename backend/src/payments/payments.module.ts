import { Module } from "@nestjs/common";
import { InvoiceController } from "./invoice.controller";
import { PrismaModule } from "../prisma/prisma.module";
import { InvoiceService } from "./invoice.service";
import { FinancialService } from "./financial.service";
import { ConfigModule } from "@nestjs/config";
import { RolesGuard } from "../common/guards/roles.guard";

@Module({
  imports: [PrismaModule, ConfigModule],
  providers: [
    InvoiceService,
    FinancialService,
    RolesGuard,
  ],
  controllers: [
    InvoiceController,
  ],
  exports: [
    InvoiceService,
    FinancialService,
  ],
})
export class PaymentsModule {}
