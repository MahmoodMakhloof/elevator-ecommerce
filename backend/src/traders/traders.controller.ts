import { MemberAccess } from '../business/member-access';
import { can } from '../business/business-permissions';
import { withoutRevenue } from './analytics-view';
import {
  Controller,
  Get,
  Param,
  Patch,
  Body,
  UseGuards,
  Delete,
  Post,
  Query,
} from "@nestjs/common";
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse } from "@nestjs/swagger";
import { TradersService } from "./traders.service";
import { FinancialService } from "../payments/financial.service";
import { UpdateTraderDto } from "./dto/update-trader.dto";
import { AdminCreateTraderDto, AdminUpdateTraderDto } from "./dto/admin-trader.dto";
import { TraderAccountsService } from "./trader-accounts.service";
import {
  DeprecatedSettlementDto,
  TraderAnalyticsQueryDto,
  TraderListQueryDto,
  UpdateTraderSectionsDto,
} from "./dto/traders-query.dto";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { RolesGuard } from "../common/guards/roles.guard";
import { Roles } from "../common/decorators/roles.decorator";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { SectionsService } from "../sections/sections.service";

@ApiTags("traders")
@Controller("traders")
export class TradersController {
  constructor(
    private readonly tradersService: TradersService,
    private readonly financialService: FinancialService,
    private readonly sectionsService: SectionsService,
    private readonly traderAccounts: TraderAccountsService,
  ) {}

  // The supplier directory is internal: customers only ever see Montra.
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("ADMIN")
  @Get()
  @ApiBearerAuth()
  @ApiOperation({ summary: "Get all traders" })
  findAll(@Query() query: TraderListQueryDto) {
    return this.tradersService.findAll(query.sortBy, query.limit);
  }

  // The portal serves suppliers and cabin factories alike (TraderProfile).
  @MemberAccess('inbox.read')
  @Get("me")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("TRADER", "CABIN_MANUFACTURER")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Get my trader profile" })
  getMyProfile(@CurrentUser() user: any) {
    // A team member gets the member-safe projection (traders/profile-view.ts).
    return this.tradersService.getMyProfileView(user.id, user.actingMember ?? null);
  }

  @Patch("me")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("TRADER", "CABIN_MANUFACTURER")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Update my trader profile" })
  updateMyProfile(@CurrentUser() user: any, @Body() dto: UpdateTraderDto) {
    return this.tradersService.updateMyProfile(user.id, dto);
  }

  @MemberAccess('inbox.read')
  @Get("me/analytics")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("TRADER", "CABIN_MANUFACTURER")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Get analytics for my trader profile" })
  async getMyAnalytics(@CurrentUser() user: any, @Query() query: TraderAnalyticsQueryDto) {
    const analytics = await this.tradersService.getMyAnalytics(user.id, query.days ?? 30);
    // Revenue is money: a member whose role may not read money (SALES) gets the
    // non-revenue analytics only (traders/analytics-view.ts).
    return user.actingMember && !can(user.actingMember.role, 'money.read') ? withoutRevenue(analytics) : analytics;
  }

  @MemberAccess('money.read')
  @Get("me/balance")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("TRADER", "CABIN_MANUFACTURER")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Get my financial balance (Trader / Cabin Manufacturer)" })
  async getMyBalance(@CurrentUser() user: any) {
    const trader = await this.tradersService.getMyProfile(user.id);
    return this.financialService.getTraderBalance(trader.id);
  }

  @MemberAccess('money.read')
  @Get("me/balance/breakdown")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("TRADER", "CABIN_MANUFACTURER")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Get my financial balance breakdown (Trader / Cabin Manufacturer)" })
  async getMyBalanceBreakdown(@CurrentUser() user: any) {
    const trader = await this.tradersService.getMyProfile(user.id);
    const rows = await this.financialService.getTraderBalanceBreakdown(trader.id);
    // Supplier-safe: no customer total, and the per-order figure is labelled
    // as what they owe, not as the platform's margin.
    return rows.map(({ subOrderTotal, adminMargin, ...row }) => ({
      ...row,
      duesAmount: adminMargin,
    }));
  }

  @Post("me/settlements")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("TRADER")
  @ApiBearerAuth()
  @ApiOperation({ summary: "DEPRECATED: Initiate settlement (Trader only)" })
  @ApiResponse({ status: 200, description: "Settlements are now handled via commission invoices" })
  async initiateMySettlement(
    @CurrentUser() user: any,
    @Body() _dto: DeprecatedSettlementDto,
  ) {
    const trader = await this.tradersService.getMyProfile(user.id);
    return {
      message: "Settlement system has been deprecated. Use commission invoices for payments.",
      traderId: trader.id,
    };
  }

  @MemberAccess('money.read')
  @Get("me/settlements/history")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("TRADER")
  @ApiBearerAuth()
  @ApiOperation({ summary: "DEPRECATED: Get my settlement history (Trader only)" })
  async getMySettlementHistory(@CurrentUser() user: any) {
    const trader = await this.tradersService.getMyProfile(user.id);
    return {
      message: "Settlement system has been deprecated. Use commission invoices for payments.",
      traderId: trader.id,
      history: [],
    };
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("ADMIN")
  @Get(":id")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Get trader by ID" })
  findOne(@Param("id") id: string) {
    return this.tradersService.findOne(id);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("ADMIN")
  @Get("slug/:slug")
  @ApiBearerAuth()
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

  @Post("admin")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("ADMIN")
  @ApiBearerAuth()
  @ApiOperation({
    summary: "Create a trader (Admin): phone sign-in, country, categories and export countries",
  })
  createByAdmin(@Body() dto: AdminCreateTraderDto) {
    return this.traderAccounts.createTrader(dto);
  }

  @Get("admin/:id/market")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("ADMIN")
  @ApiBearerAuth()
  @ApiOperation({ summary: "A trader's open-market matching: country, categories, export countries, mute" })
  getMarketProfile(@Param("id") id: string) {
    return this.traderAccounts.getMarketProfile(id);
  }

  @Patch("admin/:id")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("ADMIN")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Update trader by admin (also country, categories, export countries)" })
  async updateByAdmin(@Param("id") id: string, @Body() dto: AdminUpdateTraderDto) {
    const { countryCode, interestCategoryIds, servedCountries, isFoundingTrader, ...profile } = dto;
    const updated = await this.tradersService.updateByAdmin(id, profile);
    // Country first: the founding cap is per country.
    let warnings: string[] = [];
    if (countryCode !== undefined || interestCategoryIds !== undefined || servedCountries !== undefined) {
      warnings = (await this.traderAccounts.setMarketProfile(id, { countryCode, interestCategoryIds, servedCountries })).warnings;
    }
    if (isFoundingTrader !== undefined) await this.traderAccounts.setFounding(id, isFoundingTrader);
    if (countryCode === undefined && interestCategoryIds === undefined && servedCountries === undefined && isFoundingTrader === undefined) return updated;
    return { ...updated, countryCode: countryCode ?? (updated as { countryCode?: string }).countryCode, isFoundingTrader, warnings };
  }

  @Delete("admin/:id")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("ADMIN")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Delete trader (Admin only)" })
  deleteTrader(@Param("id") id: string) {
    return this.tradersService.deleteTrader(id);
  }

  // Sections endpoints
  @MemberAccess('inbox.read')
  @Get("me/sections")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("TRADER")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Get my trader sections (Trader only)" })
  async getMySections(@CurrentUser() user: any) {
    const trader = await this.tradersService.getMyProfile(user.id);
    return this.sectionsService.getTraderSections(trader.id);
  }

  // Coverage areas are company settings: owner-only (profile.write), no member access.
  @Post("me/sections")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("TRADER")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Update my trader sections (Trader only)" })
  async updateMySections(@CurrentUser() user: any, @Body() dto: UpdateTraderSectionsDto) {
    const trader = await this.tradersService.getMyProfile(user.id);
    return this.sectionsService.updateTraderSections(trader.id, dto.sectionIds);
  }

  // Same coverage settings as POST me/sections: owner-only.
  @Patch("me/sections/:sectionId/toggle")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles("TRADER")
  @ApiBearerAuth()
  @ApiOperation({ summary: "Toggle section active/inactive status (Trader only)" })
  async toggleMySection(@CurrentUser() user: any, @Param("sectionId") sectionId: string) {
    const trader = await this.tradersService.getMyProfile(user.id);
    return this.sectionsService.toggleTraderSection(trader.id, sectionId);
  }
}
