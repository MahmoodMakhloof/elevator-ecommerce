import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module";
import { FinancialDispositionsService } from "./financial-dispositions.service";
import { FinancialDispositionsController } from "./financial-dispositions.controller";

@Module({
  imports: [PrismaModule],
  controllers: [FinancialDispositionsController],
  providers: [FinancialDispositionsService],
  exports: [FinancialDispositionsService],
})
export class FinancialDispositionsModule {}
