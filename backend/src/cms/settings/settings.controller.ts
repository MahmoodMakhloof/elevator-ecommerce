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
    this.logger.log(`Received batch settings payload (type: ${typeof body}, isArray: ${Array.isArray(body)})`);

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
      this.logger.error(`Invalid payload format. Expected array or {settings: [...]}, got: ${typeof payload}`);
      throw new BadRequestException(
        "Payload must be an array of {key, value} objects or { settings: [...] }"
      );
    }

    if (settingsArray.length === 0) {
      this.logger.warn("Empty settings array received");
      throw new BadRequestException("No settings provided. Please provide at least one setting.");
    }

    // Normalize and validate settings
    const normalized = (settingsArray as any[])
      .filter((s: any) => {
        if (!s || typeof s !== "object") {
          this.logger.warn(`Skipping invalid setting item: ${JSON.stringify(s)}`);
          return false;
        }
        if (typeof s.key !== "string" || s.key.trim() === "") {
          this.logger.warn(`Skipping setting with invalid key: ${JSON.stringify(s)}`);
          return false;
        }
        return true;
      })
      .map((s: any) => ({ 
        key: String(s.key).trim(), 
        value: s?.value !== undefined && s?.value !== null ? String(s.value) : "" 
      }));

    if (normalized.length === 0) {
      this.logger.warn("No valid settings after normalization");
      throw new BadRequestException("No valid settings provided. All settings must have a valid key.");
    }

    this.logger.log(`Saving ${normalized.length} settings: ${normalized.map(s => s.key).join(", ")}`);

    try {
      const result = this.settingsService.setMultipleSettings(normalized);
      this.logger.log(`Successfully saved ${normalized.length} settings`);
      return result;
    } catch (error: any) {
      this.logger.error(
        `Failed to persist batch settings: ${error?.message ?? error}`
      );
      // Re-throw with more context if it's not already a BadRequestException
      if (error instanceof BadRequestException) {
        throw error;
      }
      throw new BadRequestException(
        `Failed to save settings: ${error?.message || "Unknown error"}`
      );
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
