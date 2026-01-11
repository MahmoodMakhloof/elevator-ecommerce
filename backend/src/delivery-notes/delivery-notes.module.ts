import { Module, forwardRef } from "@nestjs/common";
import { DeliveryNotesService } from "./delivery-notes.service";
import { DeliveryNotesController } from "./delivery-notes.controller";
import { PrismaModule } from "../prisma/prisma.module";
import { PaymentsModule } from "../payments/payments.module";
import { CommissionsModule } from "../commissions/commissions.module";

@Module({
  imports: [
    PrismaModule,
    forwardRef(() => PaymentsModule), // For LedgerService
    CommissionsModule, // For CommissionService
  ],
  controllers: [DeliveryNotesController],
  providers: [DeliveryNotesService],
  exports: [DeliveryNotesService],
})
export class DeliveryNotesModule {}
