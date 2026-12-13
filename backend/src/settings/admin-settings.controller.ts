import { Body, Controller, Get, Patch, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { RolesGuard } from "../common/guards/roles.guard";
import { Roles } from "../common/decorators/roles.decorator";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { SettingsFacadeService } from "./settings-facade.service";
import { UpdateSiteSettingsDto } from "./dto/update-site-settings.dto";

/**
 * The unified settings screen's endpoint. Serves the registry (so the UI
 * renders itself) alongside the current values, and takes a partial map back.
 */
@ApiTags("admin")
@Controller("admin/settings")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles("ADMIN")
@ApiBearerAuth()
export class AdminSettingsController {
  constructor(private readonly facade: SettingsFacadeService) {}

  @Get("all")
  @ApiOperation({ summary: "Get every registry-declared setting (Admin only)" })
  getAll() {
    return this.facade.getAdminSettings();
  }

  @Patch("all")
  @ApiOperation({ summary: "Update registry-declared settings (Admin only)" })
  updateAll(@Body() dto: UpdateSiteSettingsDto, @CurrentUser() user: any) {
    return this.facade.updateAdminSettings(dto.values, user?.id, dto.expectedVersions, dto.confirmOpen);
  }
}
