import { Module, forwardRef } from "@nestjs/common";
import { SubOrdersService } from "./sub-orders.service";
import { SubOrdersController } from "./sub-orders.controller";
import { PrismaModule } from "../prisma/prisma.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { ActivityLogsModule } from "../activity-logs/activity-logs.module";
import { PaymentsModule } from "../payments/payments.module";
import { DeliveryNotesModule } from "../delivery-notes/delivery-notes.module";

@Module({
  imports: [
    PrismaModule,
    NotificationsModule,
    ActivityLogsModule,
    forwardRef(() => PaymentsModule),
    DeliveryNotesModule,
  ],
  controllers: [SubOrdersController],
  providers: [SubOrdersService],
  exports: [SubOrdersService],
})
export class SubOrdersModule {}

