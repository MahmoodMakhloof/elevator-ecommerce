import { Module, forwardRef } from "@nestjs/common";
import { PaymentsService } from "./payments.service";
import { PaymentsController } from "./payments.controller";
import { PaymentsWebhookController } from "./payments.webhook.controller";
import { InvoiceController } from "./invoice.controller";
import { FinancialTransferController } from "./financial-transfer.controller";
import { PrismaModule } from "../prisma/prisma.module";
import { OrdersModule } from "../orders/orders.module";
import { PaymobService } from "./paymob.service";
import { DepositService } from "./deposit.service";
import { InvoiceService } from "./invoice.service";
import { LedgerService } from "./ledger.service";
import { FinancialService } from "./financial.service";
import { TraderPayoutService } from "./trader-payout.service";
import { FinancialTransferService } from "./financial-transfer.service";
import { UploadModule } from "../upload/upload.module";
import { ConfigModule } from "@nestjs/config";
import { RolesGuard } from "../common/guards/roles.guard";

@Module({
  imports: [PrismaModule, ConfigModule, UploadModule, forwardRef(() => OrdersModule)],
  providers: [
    PaymentsService,
    PaymobService,
    DepositService,
    InvoiceService,
    LedgerService,
    FinancialService,
    TraderPayoutService,
    FinancialTransferService,
    RolesGuard,
  ],
  controllers: [
    PaymentsController,
    PaymentsWebhookController,
    InvoiceController,
    FinancialTransferController,
  ],
  exports: [
    PaymentsService,
    PaymobService,
    DepositService,
    InvoiceService,
    LedgerService,
    FinancialService,
    TraderPayoutService,
    FinancialTransferService,
  ],
})
export class PaymentsModule {}
