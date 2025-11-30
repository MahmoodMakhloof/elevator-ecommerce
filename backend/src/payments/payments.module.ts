import { Module } from "@nestjs/common";
import { PaymentsService } from "./payments.service";
import { PaymentsController } from "./payments.controller";
import { PaymentsWebhookController } from "./payments.webhook.controller";
import { InvoiceController } from "./invoice.controller";
import { PrismaModule } from "../prisma/prisma.module";
import { PaymobService } from "./paymob.service";
import { DepositService } from "./deposit.service";
import { InvoiceService } from "./invoice.service";
import { LedgerService } from "./ledger.service";
import { ConfigModule } from "@nestjs/config";
import { RolesGuard } from "../common/guards/roles.guard";

@Module({
  imports: [PrismaModule, ConfigModule],
  providers: [
    PaymentsService,
    PaymobService,
    DepositService,
    InvoiceService,
    LedgerService,
    RolesGuard,
  ],
  controllers: [
    PaymentsController,
    PaymentsWebhookController,
    InvoiceController,
  ],
  exports: [
    PaymentsService,
    PaymobService,
    DepositService,
    InvoiceService,
    LedgerService,
  ],
})
export class PaymentsModule {}
