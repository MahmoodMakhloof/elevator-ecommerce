import { Module } from "@nestjs/common";
import { DeliveryNotesService } from "./delivery-notes.service";
import { DeliveryNotesController } from "./delivery-notes.controller";
import { PrismaModule } from "../prisma/prisma.module";
import { CommissionsModule } from "../commissions/commissions.module";
import { CmsModule } from "../cms/cms.module";

@Module({
  imports: [
    PrismaModule,
    CommissionsModule, // For CommissionService
    CmsModule, // For SettingsService
  ],
  controllers: [DeliveryNotesController],
  providers: [DeliveryNotesService],
  exports: [DeliveryNotesService],
})
export class DeliveryNotesModule {}
