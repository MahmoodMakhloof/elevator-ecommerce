import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Query,
  UseGuards,
  BadRequestException,
  Logger,
} from "@nestjs/common";
import { SettingsService } from "./settings.service";
import { JwtAuthGuard } from "src/common/guards/jwt-auth.guard";
import { RolesGuard } from "src/common/guards/roles.guard";
import { Roles } from "src/common/decorators/roles.decorator";
import { IsString, IsArray, ValidateNested } from "class-validator";
import { Type } from "class-transformer";

class SettingItem {
  @IsString()
  key: string;

  @IsString()
  value: string;
}

class BatchSettingsDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SettingItem)
  settings: SettingItem[];
}

@Controller("cms/settings")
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
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("ADMIN")
  setMultipleSettings(@Body() body: any) {
    this.logger.log(`Received batch settings payload: ${JSON.stringify(body)}`);

    // Accept both { settings: [...] } and bare array payloads for flexibility
    let payload = body;
    if (typeof body === "string") {
      try {
        payload = JSON.parse(body);
      } catch (e) {
        this.logger.error(`JSON parse error for batch settings: ${e}`);
        throw new BadRequestException("Invalid JSON payload");
      }
    }

    const settingsArray = Array.isArray(payload) ? payload : payload?.settings;
    if (!Array.isArray(settingsArray)) {
      throw new BadRequestException(
        "Payload must be an array or { settings: [...] }"
      );
    }

    const normalized = (settingsArray as any[])
      .filter((s: any) => s && typeof s.key === "string")
      .map((s: any) => ({ key: String(s.key), value: s?.value ?? "" }));

    if (normalized.length === 0) {
      this.logger.warn("Batch settings payload contained no valid items");
      throw new BadRequestException("No valid settings provided");
    }

    this.logger.log(`Normalized settings: ${JSON.stringify(normalized)}`);

    try {
      return this.settingsService.setMultipleSettings(normalized);
    } catch (error) {
      this.logger.error(
        `Failed to persist batch settings: ${error?.message ?? error}`
      );
      throw error;
    }
  }

  @Get(":key")
  getSetting(@Query("key") key: string) {
    return this.settingsService.getSetting(key);
  }

  @Post(":key")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("ADMIN")
  setSetting(@Query("key") key: string, @Body("value") value: string) {
    return this.settingsService.setSetting(key, value);
  }

  // Hero Section
  @Get("hero/section")
  getHeroSection() {
    return this.settingsService.getHeroSection();
  }

  @Patch("hero/section")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("ADMIN")
  updateHeroSection(@Body() data: any) {
    return this.settingsService.updateHeroSection(data);
  }

  // Marketplace Settings
  @Get("marketplace/settings")
  getMarketplaceSettings() {
    return this.settingsService.getMarketplaceSettings();
  }

  @Patch("marketplace/settings")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("ADMIN")
  updateMarketplaceSettings(@Body() data: any) {
    return this.settingsService.updateMarketplaceSettings(data);
  }
}
