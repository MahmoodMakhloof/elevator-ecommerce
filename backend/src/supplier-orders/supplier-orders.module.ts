import { Module } from "@nestjs/common";
import { SupplierOrdersController } from "./supplier-orders.controller";
import { SupplierOrdersService } from "./supplier-orders.service";
import { PrismaModule } from "../prisma/prisma.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { ServicesModule } from "../services/services.module";

@Module({
  imports: [PrismaModule, NotificationsModule, ServicesModule],
  controllers: [SupplierOrdersController],
  providers: [SupplierOrdersService],
  exports: [SupplierOrdersService],
})
export class SupplierOrdersModule {}
