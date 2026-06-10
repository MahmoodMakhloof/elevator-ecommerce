import {
  Controller,
  Get,
  Post,
  Body,
  Query,
  UseGuards,
  BadRequestException,
  Logger,
} from "@nestjs/common";
import { SettingsService } from "./settings.service";
import { JwtAuthGuard } from "src/common/guards/jwt-auth.guard";
import { RolesGuard } from "src/common/guards/roles.guard";
import { Roles } from "src/common/decorators/roles.decorator";

@Controller("company-settings")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles("ADMIN")
export class SettingsController {
  private readonly logger = new Logger("SettingsController");

  constructor(private settingsService: SettingsService) {}

  @Get("all")
  getAllSettings() {
    return this.settingsService.getSettings();
  }

  @Get("keys")
  getSettingsByKeys(@Query("keys") keys: string) {
    const keyArray = keys ? keys.split(",") : [];
    return this.settingsService.getSettings(keyArray);
  }

  @Post("batch")
  setMultipleSettings(@Body() body: any) {
    // Accept both { settings: [...] } and bare array payloads for flexibility
    const settingsArray = Array.isArray(body) ? body : body?.settings;
    if (!Array.isArray(settingsArray)) {
      throw new BadRequestException(
        "Payload must be an array of {key, value} objects or { settings: [...] }"
      );
    }

    const normalized = (settingsArray as any[])
      .filter((s: any) => s && typeof s === "object" && typeof s.key === "string" && s.key.trim() !== "")
      .map((s: any) => ({
        key: String(s.key).trim(),
        value: s?.value !== undefined && s?.value !== null ? String(s.value) : "",
      }));

    if (normalized.length === 0) {
      throw new BadRequestException("No valid settings provided. All settings must have a valid key.");
    }

    this.logger.log(`Saving ${normalized.length} settings: ${normalized.map((s) => s.key).join(", ")}`);
    return this.settingsService.setMultipleSettings(normalized);
  }
}
