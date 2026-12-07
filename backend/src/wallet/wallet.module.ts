import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module";
import { WalletService } from "./wallet.service";
import { WalletTopupService } from "./wallet-topup.service";
import { WalletController } from "./wallet.controller";
import { WalletAdminController } from "./wallet-admin.controller";
import { UploadModule } from "../upload/upload.module";
import { WalletWithdrawalService } from "./wallet-withdrawal.service";
import { WalletWithdrawalAdminController, WalletWithdrawalController } from "./wallet-withdrawal.controller";

@Module({
  imports: [PrismaModule, UploadModule],
  controllers: [WalletController, WalletAdminController, WalletWithdrawalController, WalletWithdrawalAdminController],
  providers: [WalletService, WalletTopupService, WalletWithdrawalService],
  exports: [WalletService],
})
export class WalletModule {}
