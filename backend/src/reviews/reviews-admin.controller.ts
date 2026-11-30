import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { RolesGuard } from "../common/guards/roles.guard";
import { Roles } from "../common/decorators/roles.decorator";
import { ReviewsService } from "./reviews.service";
import { ReviewVisibilityDto } from "./dto/review-visibility.dto";
import { MarketReviewsQueryDto } from "./dto/market-reviews-query.dto";
import { setMarketReviewVisibility } from "./market-review-moderation";
import { PrismaService } from "../prisma/prisma.service";
import { OpenMarketService } from "../open-market/open-market.service";

@ApiTags("admin/reviews")
@Controller("admin/reviews")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles("ADMIN")
@ApiBearerAuth()
export class ReviewsAdminController {
  constructor(
    private readonly reviewsService: ReviewsService,
    private readonly prisma: PrismaService,
    private readonly market: OpenMarketService,
  ) {}

  @Get()
  @ApiOperation({ summary: "Order reviews for moderation (one row per order)" })
  list(@Query("page") page?: string, @Query("limit") limit?: string) {
    return this.reviewsService.adminListOrderReviews(page ? +page : 1, limit ? +limit : 20);
  }

  @Get("market")
  @ApiOperation({ summary: "Open-market reviews (trader ratings after a contact) for moderation" })
  listMarket(@Query() q: MarketReviewsQueryDto) {
    return this.reviewsService.adminListMarketReviews(q);
  }

  @Patch("market/:id/visibility")
  @ApiOperation({ summary: "Hide/show an open-market review; the trader's rating is recomputed without hidden reviews" })
  setMarketVisibility(@Param("id", ParseUUIDPipe) id: string, @Body() dto: ReviewVisibilityDto) {
    return setMarketReviewVisibility(this.prisma, (traderId) => this.market.refreshTraderRating(traderId), id, dto.isPublic);
  }

  @Patch("order/:orderId/visibility")
  @ApiOperation({ summary: "Show/hide an order review on the public Montra rating" })
  setVisibility(@Param("orderId") orderId: string, @Body() dto: ReviewVisibilityDto) {
    return this.reviewsService.setOrderReviewVisibility(orderId, dto.isPublic);
  }
}
