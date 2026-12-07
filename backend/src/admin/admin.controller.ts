import { Controller, Get, UseGuards, Query, Patch, Body, Param, ParseUUIDPipe, Post } from "@nestjs/common";
import {
  ApiTags,
  ApiOperation,
  ApiBearerAuth,
  ApiQuery,
  ApiResponse,
} from "@nestjs/swagger";
import { AdminService } from "./admin.service";
import { OperationsAnalyticsService } from "./operations-analytics.service";
import { OpsInboxService } from "./ops-inbox.service";
import { AdminDealsService, DEAL_MARKETS, DealMarket } from "./admin-deals.service";
import { FinancialService } from "../payments/financial.service";
import { UpdatePricingSettingsDto } from "./dto/update-pricing-settings.dto";
import { AdminSettlementDto, SystemSettingEntryDto, SystemSettingsArrayPipe } from "./dto/admin-bodies.dto";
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
  constructor(
    private readonly adminService: AdminService,
    private readonly financialService: FinancialService,
    private readonly operationsAnalytics: OperationsAnalyticsService,
    private readonly opsInbox: OpsInboxService,
    private readonly deals: AdminDealsService,
  ) {}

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

  @Get("ops-inbox")
  @ApiOperation({ summary: "Every queue waiting on an admin: count + oldest-waiting age per source (Admin only)" })
  getOpsInbox() {
    return this.opsInbox.getInbox();
  }

  @Get("deals")
  @ApiOperation({ summary: "«الصفقات المؤكدة»: confirmed deals across the open market, used market, services and tenders, newest first, with per-market totals per currency (Admin only)" })
  @ApiQuery({ name: "market", required: false, enum: DEAL_MARKETS as unknown as string[] })
  @ApiQuery({ name: "countryCode", required: false })
  @ApiQuery({ name: "from", required: false, description: "ISO date (inclusive)" })
  @ApiQuery({ name: "to", required: false, description: "ISO date (exclusive)" })
  @ApiQuery({ name: "page", required: false })
  @ApiQuery({ name: "limit", required: false })
  getDeals(
    @Query("market") market?: string,
    @Query("countryCode") countryCode?: string,
    @Query("from") from?: string,
    @Query("to") to?: string,
    @Query("page") page?: string,
    @Query("limit") limit?: string,
  ) {
    const date = (v?: string) => {
      const d = v ? new Date(v) : null;
      return d && !Number.isNaN(d.getTime()) ? d : undefined;
    };
    const cc = countryCode?.trim().toUpperCase();
    return this.deals.list({
      market: (DEAL_MARKETS as readonly string[]).includes(market ?? "") ? (market as DealMarket) : undefined,
      countryCode: cc && /^[A-Z]{2}$/.test(cc) ? cc : undefined,
      from: date(from),
      to: date(to),
      page: page ? parseInt(page, 10) || 1 : 1,
      limit: limit ? parseInt(limit, 10) || 30 : 30,
    });
  }

  @Get("fulfilment-queue")
  @ApiOperation({ summary: "Sub-orders waiting for a supplier (needsSourcing) or with a failed delivery (deliveryFailed), oldest first (Admin only)" })
  @ApiQuery({ name: "kind", required: false, enum: ["needsSourcing", "deliveryFailed"] })
  getFulfilmentQueue(@Query("kind") kind?: string) {
    return this.opsInbox.fulfilmentQueue(kind === "deliveryFailed" ? "deliveryFailed" : "needsSourcing");
  }

  @Get("analytics/operations")
  @ApiOperation({ summary: "Returns, cabins, service requests and project funnel analytics (Admin only)" })
  @ApiQuery({ name: "days", required: false, enum: [7, 30, 90, 365] })
  getOperationsAnalytics(@Query("days") days?: string) {
    return this.operationsAnalytics.getOperationsAnalytics(days);
  }

  @Get("ledger/entries")
  @ApiOperation({ summary: "Get ledger entries - DEPRECATED (Admin only)" })
  @ApiQuery({ name: "userId", required: false })
  @ApiQuery({ name: "orderId", required: false })
  @ApiQuery({ name: "entryType", required: false })
  @ApiQuery({ name: "startDate", required: false })
  @ApiQuery({ name: "endDate", required: false })
  @ApiQuery({ name: "limit", required: false })
  @ApiQuery({ name: "offset", required: false })
  getLedgerEntries(@Query() query: any) {
    return this.adminService.getLedgerEntries({
      userId: query.userId,
      orderId: query.orderId,
      entryType: query.entryType,
      startDate: query.startDate,
      endDate: query.endDate,
      limit: query.limit ? parseInt(query.limit) : 50,
      offset: query.offset ? parseInt(query.offset) : 0,
    });
  }

  @Get("ledger/user/:userId/balance")
  @ApiOperation({ summary: "Get user ledger balance - DEPRECATED (Admin only)" })
  getUserLedgerBalance(@Param("userId") userId: string) {
    return this.adminService.getUserLedgerBalance(userId);
  }

  @Get("ledger/analytics")
  @ApiOperation({ summary: "Get comprehensive financial analytics (Admin only)" })
  @ApiQuery({ name: "startDate", required: false, type: String })
  @ApiQuery({ name: "endDate", required: false, type: String })
  getLedgerAnalytics(
    @Query("startDate") startDate?: string,
    @Query("endDate") endDate?: string
  ) {
    const end = endDate ? new Date(endDate) : undefined;
    return this.adminService.getLedgerAnalytics(startDate, end);
  }

  @Get("webhook-events")
  @ApiOperation({ summary: "Get webhook events log - DEPRECATED (Admin only)" })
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
    @Body() dto: UpdatePricingSettingsDto,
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
    @Body(SystemSettingsArrayPipe) settings: SystemSettingEntryDto[]
  ) {
    return this.adminService.updateSystemSettings(settings, user.id);
  }

  @Get("financial/traders")
  @ApiOperation({ summary: "Get all traders balances (Admin only)" })
  getTradersBalances() {
    return this.financialService.getAllTradersBalances();
  }

  @Get("financial/traders/:traderId")
  @ApiOperation({ summary: "Get trader balance details (Admin only)" })
  getTraderBalance(@Param("traderId", ParseUUIDPipe) traderId: string) {
    return this.financialService.getTraderBalance(traderId);
  }

  @Get("financial/traders/:traderId/breakdown")
  @ApiOperation({ summary: "Get trader balance breakdown by SubOrder (Admin only)" })
  getTraderBalanceBreakdown(@Param("traderId", ParseUUIDPipe) traderId: string) {
    return this.financialService.getTraderBalanceBreakdown(traderId);
  }

  @Get("financial/traders/:traderId/breakdown-unified")
  @ApiOperation({ summary: "Get trader balance breakdown over delivered SubOrders (Admin only)" })
  getTraderBalanceBreakdownUnified(@Param("traderId", ParseUUIDPipe) traderId: string) {
    return this.financialService.getTraderBalanceBreakdownUnified(traderId);
  }

  @Get("financial/orders/:orderId")
  @ApiOperation({ summary: "Get order financial details (Admin only)" })
  getOrderFinancialDetails(@Param("orderId", ParseUUIDPipe) orderId: string) {
    return this.financialService.getOrderFinancialDetails(orderId);
  }

  @Get("financial/deposit-escrow")
  @ApiOperation({ summary: "Cabin deposit escrow summary — held + lifetime movements (Admin only)" })
  getDepositEscrowSummary() {
    return this.financialService.getDepositEscrowSummary();
  }

  @Post("settlements/traders/:traderId")
  @ApiOperation({ summary: "DEPRECATED: Initiate settlement for a trader (Admin only)" })
  @ApiResponse({ status: 200, description: "Settlements are now handled via commission system" })
  async initiateTraderSettlement(
    @Param("traderId", ParseUUIDPipe) traderId: string,
    @CurrentUser() user: any,
    @Body() _dto: AdminSettlementDto
  ) {
    return {
      message: "Settlement system has been deprecated. Use commission invoices for trader payments.",
      traderId,
    };
  }

  @Get("settlements/pending")
  @ApiOperation({ summary: "DEPRECATED: Get all pending settlements (Admin only)" })
  async getPendingSettlements() {
    return {
      message: "Settlement system has been deprecated. Use commission invoices for trader payments.",
      settlements: [],
    };
  }

  @Get("settlements/traders/:traderId/history")
  @ApiOperation({ summary: "DEPRECATED: Get settlement history for a trader (Admin only)" })
  async getTraderSettlementHistory(@Param("traderId", ParseUUIDPipe) traderId: string) {
    return {
      message: "Settlement system has been deprecated. Use commission invoices for trader payments.",
      traderId,
      history: [],
    };
  }
}
