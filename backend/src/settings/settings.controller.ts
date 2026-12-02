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
import { PrismaService } from "../prisma/prisma.service";
import { assertWritesFresh, validateSettingWrites } from "./settings-write-guard";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { RolesGuard } from "../common/guards/roles.guard";
import { Roles } from "../common/decorators/roles.decorator";

@Controller("company-settings")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles("ADMIN")
export class SettingsController {
  private readonly logger = new Logger("SettingsController");

  constructor(
    private settingsService: SettingsService,
    private prisma: PrismaService,
  ) {}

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
  async setMultipleSettings(@Body() body: any) {
    // Accept both { settings: [...] } and bare array payloads for flexibility
    const settingsArray = Array.isArray(body) ? body : body?.settings;
    if (!Array.isArray(settingsArray)) {
      throw new BadRequestException(
        "Payload must be an array of {key, value} objects or { settings: [...] }"
      );
    }

    const entries = (settingsArray as any[]).filter(
      (s: any) => s && typeof s === "object" && typeof s.key === "string" && s.key.trim() !== "",
    );
    if (entries.length === 0) {
      throw new BadRequestException("No valid settings provided. All settings must have a valid key.");
    }

    // Registry keys are validated like the unified screen; legacy keys the
    // registry does not declare (company.phone fallback) pass a format check.
    const normalized = validateSettingWrites(
      entries.map((s: any) => ({
        key: s.key,
        value: s.value,
        expectedUpdatedAt: s.expectedUpdatedAt,
      })),
      { store: "company", allowUnknown: true },
    );
    await assertWritesFresh(this.prisma, "company", normalized, "POST /company-settings/batch");

    this.logger.log(`Saving ${normalized.length} settings: ${normalized.map((s) => s.key).join(", ")}`);
    return this.settingsService.setMultipleSettings(normalized);
  }
}
