import { Controller, Get, UseGuards, Query, Patch, Body } from "@nestjs/common";
import {
  ApiTags,
  ApiOperation,
  ApiBearerAuth,
  ApiQuery,
} from "@nestjs/swagger";
import { AdminService } from "./admin.service";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { RolesGuard } from "../common/guards/roles.guard";
import { Roles } from "../common/decorators/roles.decorator";
import { CurrentUser } from "../common/decorators/current-user.decorator";

@ApiTags("admin")
@Controller("admin")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles("ADMIN")
@ApiBearerAuth()
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get("stats")
  @ApiOperation({ summary: "Get platform statistics (Admin only)" })
  getStats() {
    return this.adminService.getStats();
  }

  @Get("analytics")
  @ApiOperation({ summary: "Get analytics data (Admin only)" })
  getAnalytics() {
    return this.adminService.getAnalytics();
  }

  @Get("webhook-events")
  @ApiOperation({ summary: "Get webhook events log (Admin only)" })
  @ApiQuery({ name: "provider", required: false })
  @ApiQuery({ name: "orderId", required: false })
  @ApiQuery({ name: "limit", required: false })
  getWebhookEvents(
    @Query("provider") provider?: string,
    @Query("orderId") orderId?: string,
    @Query("limit") limit?: string
  ) {
    return this.adminService.getWebhookEvents({
      provider,
      orderId,
      limit: limit ? parseInt(limit, 10) : 50,
    });
  }

  @Get("settings/pricing")
  @ApiOperation({ summary: "Get commission pricing settings (Admin only)" })
  getPricingSettings() {
    return this.adminService.getPricingSettings();
  }

  @Patch("settings/pricing")
  @ApiOperation({ summary: "Update commission pricing settings (Admin only)" })
  updatePricingSettings(
    @Body() dto: { commissionRate?: number; commissionMaxCap?: number },
    @CurrentUser() user: any
  ) {
    return this.adminService.updatePricingSettings(dto, user.id);
  }

  @Get("settings")
  @ApiOperation({ summary: "Get all system settings (Admin only)" })
  getSystemSettings() {
    return this.adminService.getSystemSettings();
  }

  @Patch("settings")
  @ApiOperation({ summary: "Update system settings (Admin only)" })
  updateSystemSettings(
    @CurrentUser() user: any,
    @Body() settings: Array<{ key: string; value: string }>
  ) {
    return this.adminService.updateSystemSettings(settings, user.id);
  }
}
