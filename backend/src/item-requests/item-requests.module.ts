import { Module } from "@nestjs/common";
import { ItemRequestsController } from "./item-requests.controller";
import { ItemRequestsService } from "./item-requests.service";
import { NotificationsModule } from "../notifications/notifications.module";

@Module({
  imports: [NotificationsModule],
  controllers: [ItemRequestsController],
  providers: [ItemRequestsService],
})
export class ItemRequestsModule {}
