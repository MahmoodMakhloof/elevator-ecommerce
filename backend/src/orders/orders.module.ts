import { Module, forwardRef } from "@nestjs/common";
import { OrdersService } from "./orders.service";
import { OrdersController } from "./orders.controller";
import { PrismaModule } from "../prisma/prisma.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { ActivityLogsModule } from "../activity-logs/activity-logs.module";
import { PricingEngineModule } from "../pricing-engine/pricing-engine.module";
import { ServicesModule } from "../services/services.module";
import { PaymentsModule } from "../payments/payments.module";
import { SubOrdersModule } from "../sub-orders/sub-orders.module";

@Module({
  imports: [
    PrismaModule,
    NotificationsModule,
    ActivityLogsModule,
    PricingEngineModule,
    ServicesModule,
    forwardRef(() => PaymentsModule),
    SubOrdersModule,
  ],
  controllers: [OrdersController],
  providers: [OrdersService],
  exports: [OrdersService],
})
export class OrdersModule {}
