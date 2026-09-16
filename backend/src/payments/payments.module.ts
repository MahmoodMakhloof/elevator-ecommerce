import { Module, forwardRef } from "@nestjs/common";
import { InvoiceController } from "./invoice.controller";
import { PrismaModule } from "../prisma/prisma.module";
import { InvoiceService } from "./invoice.service";
import { FinancialService } from "./financial.service";
import { ConfigModule } from "@nestjs/config";
import { RolesGuard } from "../common/guards/roles.guard";
import { SettingsModule } from "../settings/settings.module";
import { OrdersModule } from "../orders/orders.module";

@Module({
  imports: [PrismaModule, ConfigModule, SettingsModule, forwardRef(() => OrdersModule)],
  providers: [InvoiceService, FinancialService, RolesGuard],
  controllers: [InvoiceController],
  exports: [InvoiceService, FinancialService],
})
export class PaymentsModule {}
