import { Body, Controller, Get, Param, Patch, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { RolesGuard } from "../common/guards/roles.guard";
import { Roles } from "../common/decorators/roles.decorator";
import { ReviewsService } from "./reviews.service";
import { ReviewVisibilityDto } from "./dto/review-visibility.dto";

@ApiTags("admin/reviews")
@Controller("admin/reviews")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles("ADMIN")
@ApiBearerAuth()
export class ReviewsAdminController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Get()
  @ApiOperation({ summary: "Order reviews for moderation (one row per order)" })
  list(@Query("page") page?: string, @Query("limit") limit?: string) {
    return this.reviewsService.adminListOrderReviews(page ? +page : 1, limit ? +limit : 20);
  }

  @Patch("order/:orderId/visibility")
  @ApiOperation({ summary: "Show/hide an order review on the public Montra rating" })
  setVisibility(@Param("orderId") orderId: string, @Body() dto: ReviewVisibilityDto) {
    return this.reviewsService.setOrderReviewVisibility(orderId, dto.isPublic);
  }
}
