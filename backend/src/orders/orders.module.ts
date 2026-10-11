import { Module, forwardRef } from "@nestjs/common";
import { OrdersService } from "./orders.service";
import { DepositHoldExpiryCronService } from "./deposit-hold-expiry-cron.service";
import { OrdersController } from "./orders.controller";
import { PrismaModule } from "../prisma/prisma.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { ActivityLogsModule } from "../activity-logs/activity-logs.module";
import { PricingEngineModule } from "../pricing-engine/pricing-engine.module";
import { ServicesModule } from "../services/services.module";
import { SubOrdersModule } from "../sub-orders/sub-orders.module";
import { ShippingModule } from "../shipping/shipping.module";
import { SectionsModule } from "../sections/sections.module";
import { PaymentsModule } from "../payments/payments.module";
import { LoyaltyModule } from "../loyalty/loyalty.module";
import { WalletModule } from "../wallet/wallet.module";
import { UploadModule } from "../upload/upload.module";

@Module({
  imports: [
    PrismaModule,
    UploadModule,
    NotificationsModule,
    ActivityLogsModule,
    PricingEngineModule,
    ServicesModule,
    SubOrdersModule,
    ShippingModule,
    SectionsModule,
    forwardRef(() => PaymentsModule),
    LoyaltyModule,
    WalletModule,
  ],
  controllers: [OrdersController],
  providers: [OrdersService, DepositHoldExpiryCronService],
  exports: [OrdersService],
})
export class OrdersModule {}
