import { Module } from "@nestjs/common";
import { SupplierOrdersController } from "./supplier-orders.controller";
import { SupplierOrdersService } from "./supplier-orders.service";
import { PrismaModule } from "../prisma/prisma.module";
import { NotificationsModule } from "../notifications/notifications.module";

@Module({
  imports: [PrismaModule, NotificationsModule],
  controllers: [SupplierOrdersController],
  providers: [SupplierOrdersService],
  exports: [SupplierOrdersService],
})
export class SupplierOrdersModule {}
