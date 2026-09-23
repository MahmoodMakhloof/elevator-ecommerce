import { Module } from "@nestjs/common";
import { PrismaService } from "src/prisma/prisma.service";
import { SettingsService } from "./settings.service";
import { SettingsController } from "./settings.controller";
import { SettingsFacadeService } from "./settings-facade.service";
import { AdminSettingsController } from "./admin-settings.controller";
import { SiteConfigController } from "./site-config.controller";
import { PlatformPaymentDetailsController } from "./platform-payment-details.controller";

@Module({
  controllers: [
    SettingsController,
    AdminSettingsController,
    SiteConfigController,
    PlatformPaymentDetailsController,
  ],
  providers: [PrismaService, SettingsService, SettingsFacadeService],
  exports: [SettingsService, SettingsFacadeService],
})
export class SettingsModule {}
