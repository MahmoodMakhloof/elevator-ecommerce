import { Module } from "@nestjs/common";
import { ReturnsController } from "./returns.controller";
import { ReturnsService } from "./returns.service";
import { PrismaModule } from "../prisma/prisma.module";
import { PrismaService } from "../prisma/prisma.service";
import { NotificationsModule } from "../notifications/notifications.module";
import { OrdersModule } from "../orders/orders.module";
import { CommissionsModule } from "../commissions/commissions.module";
import { WalletModule } from "../wallet/wallet.module";
import { ReturnsEscalationCronService } from "./returns-escalation-cron.service";

@Module({
  imports: [PrismaModule, NotificationsModule, OrdersModule, CommissionsModule, WalletModule],
  controllers: [ReturnsController],
  providers: [ReturnsService, PrismaService, ReturnsEscalationCronService],
  exports: [ReturnsService],
})
export class ReturnsModule {}

