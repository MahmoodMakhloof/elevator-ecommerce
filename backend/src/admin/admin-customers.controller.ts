import { Controller, Get, Param, Patch, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { RolesGuard } from "../common/guards/roles.guard";
import { Roles } from "../common/decorators/roles.decorator";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { AdminCustomersService } from "./admin-customers.service";

@ApiTags("admin/customers")
@Controller("admin/customers")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles("ADMIN")
@ApiBearerAuth()
export class AdminCustomersController {
  constructor(private readonly adminCustomersService: AdminCustomersService) {}

  @Get("flagged")
  @ApiOperation({ summary: "Customers flagged WARNING/BLOCKED for repeated delivery failures" })
  findFlagged() {
    return this.adminCustomersService.findFlagged();
  }

  @Get(":id/trust")
  @ApiOperation({ summary: "A customer's trust standing + failed-delivery history" })
  getTrustProfile(@Param("id") id: string) {
    return this.adminCustomersService.getTrustProfile(id);
  }

  @Patch(":id/unblock")
  @ApiOperation({ summary: "Lift an auto-block and reset the customer's trust counter" })
  unblock(@Param("id") id: string, @CurrentUser("id") adminId: string) {
    return this.adminCustomersService.unblock(id, adminId);
  }
}
