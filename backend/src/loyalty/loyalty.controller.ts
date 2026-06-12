import { Controller, Get, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { LoyaltyService } from "./loyalty.service";

@ApiTags("loyalty")
@Controller("client/loyalty")
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class LoyaltyController {
  constructor(private readonly loyaltyService: LoyaltyService) {}

  @Get("me")
  @ApiOperation({
    summary:
      "Current customer's loyalty profile: tier, discount, progress to next tier, monthly cap usage",
  })
  getMyLoyalty(@CurrentUser() user: { id: string }) {
    return this.loyaltyService.getProfile(user.id);
  }
}
