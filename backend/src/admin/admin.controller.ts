import { Controller, Get, UseGuards, Query } from "@nestjs/common";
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
}
