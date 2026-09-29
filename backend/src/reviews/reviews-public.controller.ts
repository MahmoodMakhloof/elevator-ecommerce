import { Controller, Get } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { Public } from "../common/decorators/public.decorator";
import { ReviewsService } from "./reviews.service";

@ApiTags("client/reviews")
@Controller("client/reviews")
export class ReviewsPublicController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Public()
  @Get("summary")
  @ApiOperation({ summary: "Public Montra rating (no supplier identity)" })
  summary() {
    return this.reviewsService.getPublicSummary();
  }
}
