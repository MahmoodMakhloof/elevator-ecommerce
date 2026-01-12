import { Module, forwardRef } from "@nestjs/common";
import { SubOrdersService } from "./sub-orders.service";
import { SubOrdersController } from "./sub-orders.controller";
import { OrderDetailsService } from "./order-details.service";
import { PrismaModule } from "../prisma/prisma.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { ActivityLogsModule } from "../activity-logs/activity-logs.module";
import { PaymentsModule } from "../payments/payments.module";
import { DeliveryNotesModule } from "../delivery-notes/delivery-notes.module";
import { CommissionsModule } from "../commissions/commissions.module";
import { CmsModule } from "../cms/cms.module";

@Module({
  imports: [
    PrismaModule,
    NotificationsModule,
    ActivityLogsModule,
    PaymentsModule, // For InvoiceService
    DeliveryNotesModule,
    forwardRef(() => CommissionsModule),
    CmsModule,
  ],
  controllers: [SubOrdersController],
  providers: [SubOrdersService, OrderDetailsService],
  exports: [SubOrdersService],
})
export class SubOrdersModule {}

