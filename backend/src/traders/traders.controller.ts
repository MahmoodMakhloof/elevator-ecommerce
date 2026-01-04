import {
  Controller,
  Get,
  Param,
  Patch,
  Body,
  UseGuards,
  Delete,
  Post,
} from "@nestjs/common";
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse } from "@nestjs/swagger";
import { TradersService } from "./traders.service";
import { FinancialService } from "../payments/financial.service";
import { TraderPayoutService } from "../payments/trader-payout.service";
import { UpdateTraderDto } from "./dto/update-trader.dto";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { RolesGuard } from "../common/guards/roles.guard";
import { Roles } from "../common/decorators/roles.decorator";
import { CurrentUser } from "../common/decorators/current-user.decorator";

@ApiTags("traders")
@Controller("traders")
export class TradersController {
  constructor(
    private readonly tradersService: TradersService,
    private readonly financialService: FinancialService,
    private readonly traderPayoutService: TraderPayoutService
  ) {}

  @Get()
  @ApiOperation({ summary: "Get all traders" })
  findAll() {
    return this.tradersService.findAll();
  }

  @Get("me")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Get my trader profile" })
  getMyProfile(@CurrentUser() user: any) {
    return this.tradersService.getMyProfile(user.id);
  }

  @Patch("me")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Update my trader profile" })
  updateMyProfile(@CurrentUser() user: any, @Body() dto: UpdateTraderDto) {
    return this.tradersService.updateMyProfile(user.id, dto);
  }

  @Get("me/analytics")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Get analytics for my trader profile" })
  getMyAnalytics(@CurrentUser() user: any) {
    return this.tradersService.getMyAnalytics(user.id);
  }

  @Get("me/balance")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("TRADER")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Get my financial balance (Trader only)" })
  async getMyBalance(@CurrentUser() user: any) {
    const trader = await this.tradersService.getMyProfile(user.id);
    return this.financialService.getTraderBalance(trader.id);
  }

  @Get("me/balance/breakdown")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("TRADER")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Get my financial balance breakdown (Trader only)" })
  async getMyBalanceBreakdown(@CurrentUser() user: any) {
    const trader = await this.tradersService.getMyProfile(user.id);
    return this.financialService.getTraderBalanceBreakdown(trader.id);
  }

  @Post("me/settlements")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("TRADER")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Initiate settlement for my account (Trader only)" })
  @ApiResponse({ status: 200, description: "Settlement initiated successfully" })
  @ApiResponse({ status: 400, description: "Invalid settlement request" })
  async initiateMySettlement(
    @CurrentUser() user: any,
    @Body() dto: { notes?: string; attachmentUrl?: string }
  ) {
    const trader = await this.tradersService.getMyProfile(user.id);
    return this.traderPayoutService.initiateSettlement({
      traderId: trader.id,
      notes: dto.notes,
      initiatedBy: user.id,
      attachmentUrl: dto.attachmentUrl,
    });
  }

  @Get("me/settlements/history")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("TRADER")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Get my settlement history (Trader only)" })
  async getMySettlementHistory(@CurrentUser() user: any) {
    const trader = await this.tradersService.getMyProfile(user.id);
    return this.traderPayoutService.getTraderPayoutHistory(trader.id);
  }

  @Get(":id")
  @ApiOperation({ summary: "Get trader by ID" })
  findOne(@Param("id") id: string) {
    return this.tradersService.findOne(id);
  }

  @Get("slug/:slug")
  @ApiOperation({ summary: "Get trader by slug" })
  findBySlug(@Param("slug") slug: string) {
    return this.tradersService.findBySlug(slug);
  }

  // Admin-only endpoints
  @Get("admin/all")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("ADMIN")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Get all traders including inactive (Admin only)" })
  findAllAdmin() {
    return this.tradersService.findAllAdmin();
  }

  @Patch("admin/:id")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("ADMIN")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Update trader by admin" })
  updateByAdmin(@Param("id") id: string, @Body() dto: UpdateTraderDto) {
    return this.tradersService.updateByAdmin(id, dto);
  }

  @Delete("admin/:id")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("ADMIN")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Delete trader (Admin only)" })
  deleteTrader(@Param("id") id: string) {
    return this.tradersService.deleteTrader(id);
  }
}
