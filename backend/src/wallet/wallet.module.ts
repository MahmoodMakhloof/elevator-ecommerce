import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module";
import { WalletService } from "./wallet.service";
import { WalletTopupService } from "./wallet-topup.service";
import { WalletController } from "./wallet.controller";
import { WalletAdminController } from "./wallet-admin.controller";
import { UploadModule } from "../upload/upload.module";

@Module({
  imports: [PrismaModule, UploadModule],
  controllers: [WalletController, WalletAdminController],
  providers: [WalletService, WalletTopupService],
  exports: [WalletService],
})
export class WalletModule {}
