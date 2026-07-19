import { Module, forwardRef } from "@nestjs/common";
import { SubOrdersService } from "./sub-orders.service";
import { SubOrdersController } from "./sub-orders.controller";
import { OrderDetailsService } from "./order-details.service";
import { FulfillmentReconciliationCronService } from "./fulfillment-reconciliation-cron.service";
import { PrismaModule } from "../prisma/prisma.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { ActivityLogsModule } from "../activity-logs/activity-logs.module";
import { DeliveryNotesModule } from "../delivery-notes/delivery-notes.module";
import { CommissionsModule } from "../commissions/commissions.module";
import { SettingsModule } from "../settings/settings.module";
import { ShippingModule } from "../shipping/shipping.module";
import { SectionsModule } from "../sections/sections.module";
import { PaymentsModule } from "../payments/payments.module";
import { WalletModule } from "../wallet/wallet.module";

@Module({
  imports: [
    PrismaModule,
    NotificationsModule,
    ActivityLogsModule,
    DeliveryNotesModule,
    forwardRef(() => CommissionsModule),
    SettingsModule,
    ShippingModule,
    SectionsModule,
    forwardRef(() => PaymentsModule),
    WalletModule,
  ],
  controllers: [SubOrdersController],
  providers: [SubOrdersService, OrderDetailsService, FulfillmentReconciliationCronService],
  exports: [SubOrdersService],
})
export class SubOrdersModule {}

