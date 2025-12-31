import { Module, forwardRef } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module";
import { SupplierAssignService } from "./supplier-assign.service";
import { ScoreRecalcCronService } from "./score-recalc-cron.service";
import { SubOrdersModule } from "../sub-orders/sub-orders.module";

@Module({
  imports: [
    PrismaModule,
    forwardRef(() => SubOrdersModule), // Use forwardRef to avoid circular dependency
  ],
  providers: [SupplierAssignService, ScoreRecalcCronService],
  exports: [SupplierAssignService],
})
export class ServicesModule {}
