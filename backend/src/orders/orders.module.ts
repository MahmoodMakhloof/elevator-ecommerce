import { Module } from "@nestjs/common";
import { OrdersService } from "./orders.service";
import { OrdersController } from "./orders.controller";
import { PrismaModule } from "../prisma/prisma.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { ActivityLogsModule } from "../activity-logs/activity-logs.module";
import { PricingEngineModule } from "../pricing-engine/pricing-engine.module";
import { ServicesModule } from "../services/services.module";
import { SubOrdersModule } from "../sub-orders/sub-orders.module";
import { ShippingModule } from "../shipping/shipping.module";
import { SectionsModule } from "../sections/sections.module";

@Module({
  imports: [
    PrismaModule,
    NotificationsModule,
    ActivityLogsModule,
    PricingEngineModule,
    ServicesModule,
    SubOrdersModule,
    ShippingModule,
    SectionsModule,
  ],
  controllers: [OrdersController],
  providers: [OrdersService],
  exports: [OrdersService],
})
export class OrdersModule {}
