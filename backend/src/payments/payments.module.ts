import { Module, forwardRef } from "@nestjs/common";
import { InvoiceController } from "./invoice.controller";
import { PaymobController } from "./paymob.controller";
import { PrismaModule } from "../prisma/prisma.module";
import { InvoiceService } from "./invoice.service";
import { FinancialService } from "./financial.service";
import { PaymobService } from "./paymob.service";
import { ConfigModule } from "@nestjs/config";
import { RolesGuard } from "../common/guards/roles.guard";
import { SettingsModule } from "../settings/settings.module";
import { OrdersModule } from "../orders/orders.module";

@Module({
  imports: [PrismaModule, ConfigModule, SettingsModule, forwardRef(() => OrdersModule)],
  providers: [
    InvoiceService,
    FinancialService,
    PaymobService,
    RolesGuard,
  ],
  controllers: [
    InvoiceController,
    PaymobController,
  ],
  exports: [
    InvoiceService,
    FinancialService,
    PaymobService,
  ],
})
export class PaymentsModule {}
