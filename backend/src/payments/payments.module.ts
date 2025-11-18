import { Module } from "@nestjs/common";
import { PaymentsService } from "./payments.service";
import { PaymentsController } from "./payments.controller";
import { PaymentsWebhookController } from "./payments.webhook.controller";
import { PrismaModule } from "../prisma/prisma.module";
import { FawryService } from "./fawry.service";

@Module({
  imports: [PrismaModule],
  providers: [PaymentsService, FawryService],
  controllers: [PaymentsController, PaymentsWebhookController],
  exports: [PaymentsService],
})
export class PaymentsModule {}
