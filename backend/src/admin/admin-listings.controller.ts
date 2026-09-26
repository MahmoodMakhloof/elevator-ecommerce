import { Body, Controller, Get, Param, Patch, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { RolesGuard } from "../common/guards/roles.guard";
import { Roles } from "../common/decorators/roles.decorator";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { AdminListingsService } from "./admin-listings.service";
import { ListingReviewDto } from "./dto/admin-bodies.dto";

@ApiTags("admin/listings")
@Controller("admin/listings")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles("ADMIN")
@ApiBearerAuth()
export class AdminListingsController {
  constructor(private readonly adminListingsService: AdminListingsService) {}

  @Get("pending-review")
  @ApiOperation({ summary: "Listings held by the price deviation guard" })
  findPendingReview() {
    return this.adminListingsService.findPendingReview();
  }

  @Patch(":id/review")
  @ApiOperation({ summary: "Approve or reject a price-flagged listing" })
  review(
    @CurrentUser("id") adminUserId: string,
    @Param("id") id: string,
    @Body() body: ListingReviewDto
  ) {
    return this.adminListingsService.review(adminUserId, id, body.action);
  }

  @Get(":id/price-history")
  @ApiOperation({ summary: "Price audit trail for a listing" })
  priceHistory(@Param("id") id: string) {
    return this.adminListingsService.priceHistory(id);
  }
}
