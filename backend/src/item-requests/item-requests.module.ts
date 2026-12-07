import { Module } from "@nestjs/common";
import { ItemRequestsController } from "./item-requests.controller";
import { ItemRequestsService } from "./item-requests.service";
import { NotificationsModule } from "../notifications/notifications.module";
import { SupplierListingsModule } from "../supplier-listings/supplier-listings.module";

@Module({
  imports: [NotificationsModule, SupplierListingsModule],
  controllers: [ItemRequestsController],
  providers: [ItemRequestsService],
})
export class ItemRequestsModule {}
