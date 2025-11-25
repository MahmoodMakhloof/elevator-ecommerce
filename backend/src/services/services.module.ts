import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module";
import { SupplierAssignService } from "./supplier-assign.service";
import { ScoreRecalcCronService } from "./score-recalc-cron.service";

@Module({
  imports: [PrismaModule],
  providers: [SupplierAssignService, ScoreRecalcCronService],
  exports: [SupplierAssignService],
})
export class ServicesModule {}
