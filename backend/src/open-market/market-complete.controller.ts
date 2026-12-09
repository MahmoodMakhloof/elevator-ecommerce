import { MemberAccess } from '../business/member-access';
import { Body, Controller, Get, Header, Headers, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards, UseInterceptors } from '@nestjs/common';
import { SignMarketMediaInterceptor } from './sign-media.interceptor';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { UserThrottle, UserThrottleGuard } from '../common/throttle/user-throttle.guard';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { CreateSubscriptionDto, SubscriptionReceiptDto } from '../providers/dto/providers.dto';
import { MarketDealAnswerDto } from './dto/open-market.dto';
import {
  AdminCreateFeaturedDto,
  CreateFeaturedDto,
  DealsQueryDto,
  FeaturedQueryDto,
  MarketSettingsDto,
  MarketSubscriptionsQueryDto,
  PageQueryDto,
  PriceQueryDto,
  RangeQueryDto,
  RejectSubscriptionDto,
  TraderPlanDto,
  UsedDealAnswerDto,
} from './market-complete.dto';
import { MarketDealsService } from './market-deals.service';
import { MarketSubscriptionsService } from './market-subscriptions.service';
import { MarketFeaturedService } from './market-featured.service';
import { MarketAlternativesService } from './market-alternatives.service';
import { MarketPriceIntelService } from './market-price-intel.service';
import { MarketInsightsService } from './market-insights.service';
import { OpenMarketService } from './open-market.service';
import { readMarketSettingsForAdmin, writeMarketSettings } from './market-settings';
import { PrismaService } from '../prisma/prisma.service';

const READ = { limit: 120, ttl: 60_000, name: 'market-read' };
const WRITE = { limit: 30, ttl: 60_000, name: 'market-write' };

/** Customers (any signed-in role that posts requests): deal answers and alternatives. */
@ApiTags('open-market')
@Controller()
@UseInterceptors(SignMarketMediaInterceptor)
@SkipThrottle()
@UseGuards(JwtAuthGuard, RolesGuard, UserThrottleGuard)
@UserThrottle(READ)
@Roles('CUSTOMER', 'TRADER', 'CABIN_MANUFACTURER')
@ApiBearerAuth()
export class MarketCompleteCustomerController {
  constructor(
    private readonly deals: MarketDealsService,
    private readonly alternatives: MarketAlternativesService,
  ) {}

  @Post('market/requests/:id/deal')
  @HttpCode(HttpStatus.OK)
  @UserThrottle(WRITE)
  @ApiOperation({ summary: '«اشتريت؟ من مين؟ بكام تقريبًا؟» — BOUGHT (trader among revealed + amount) / NOT_YET / BOUGHT_ELSEWHERE / GAVE_UP' })
  answer(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: MarketDealAnswerDto) {
    return this.deals.answerRequest(userId, id, dto);
  }

  @Get('market/requests/:id/alternatives')
  @ApiOperation({ summary: 'Store items (price + «اشتري الآن») and used listings matching my request' })
  alternativesFor(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.alternatives.forRequest(userId, id);
  }

  @Post('used/reveals/:revealId/deal')
  @HttpCode(HttpStatus.OK)
  @UserThrottle(WRITE)
  @ApiOperation({ summary: '«اشتريت الإعلان ده؟» — the buyer confirms (or not) after revealing a seller' })
  answerUsed(@CurrentUser('id') userId: string, @Param('revealId', ParseUUIDPipe) revealId: string, @Body() dto: UsedDealAnswerDto) {
    return this.deals.answerUsed(userId, revealId, dto);
  }
}

/** Traders: plan / usage meter, subscription, confirmed deals. */
@ApiTags('open-market')
@Controller('trader/market')
@UseInterceptors(SignMarketMediaInterceptor)
@SkipThrottle()
@UseGuards(JwtAuthGuard, RolesGuard, UserThrottleGuard)
@UserThrottle(READ)
@Roles('TRADER', 'CABIN_MANUFACTURER')
@ApiBearerAuth()
export class MarketCompleteTraderController {
  constructor(
    private readonly subs: MarketSubscriptionsService,
    private readonly deals: MarketDealsService,
    private readonly market: OpenMarketService,
    private readonly featured: MarketFeaturedService,
  ) {}

  @MemberAccess('inbox.read')
  @Get('plan')
  @ApiOperation({ summary: 'Phase, usage meter (shown when phase ≠ OPEN), subscription price, methods, history' })
  plan(@CurrentUser() user: { id: string; actingMember?: unknown }) {
    // Members: plan and usage only (no owner wallet balance, no payment history).
    return this.subs.plan(user.id, new Date(), { member: !!user.actingMember });
  }

  @Post('subscription')
  @UserThrottle(WRITE)
  @ApiOperation({ summary: 'Subscribe for N months (wallet: instant; bank transfer: then attach the receipt)' })
  subscribe(@CurrentUser('id') userId: string, @Body() dto: CreateSubscriptionDto, @Headers('idempotency-key') idemHeader?: string) {
    // Body key wins; the Idempotency-Key header is the same thing for clients that prefer it.
    return this.subs.create(userId, { ...dto, idempotencyKey: dto.idempotencyKey ?? (idemHeader || undefined) });
  }

  @Post('subscription/:id/receipt')
  @HttpCode(HttpStatus.OK)
  @UserThrottle(WRITE)
  receipt(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SubscriptionReceiptDto) {
    return this.subs.submitReceipt(userId, id, dto);
  }

  @Post('subscription/:id/cancel')
  @HttpCode(HttpStatus.OK)
  cancel(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.subs.cancel(userId, id);
  }

  // ── «ظهور مميز» (growth item 8; off by default: GET answers { enabled: false }, POST 409 FEATURED_OFF) ──

  @MemberAccess('inbox.read')
  @Get('featured')
  @ApiOperation({ summary: 'Featured placement: my categories with price and availability, methods, history ({ enabled: false } while off)' })
  featuredPlan(@CurrentUser() user: { id: string; actingMember?: unknown }) {
    return this.featured.plan(user.id, new Date(), { member: !!user.actingMember });
  }

  @Post('featured')
  @UserThrottle(WRITE)
  @ApiOperation({ summary: 'Buy a featured placement in one of my categories for N months (wallet: instant; bank transfer: then the receipt)' })
  buyFeatured(@CurrentUser('id') userId: string, @Body() dto: CreateFeaturedDto, @Headers('idempotency-key') idemHeader?: string) {
    return this.featured.create(userId, { ...dto, idempotencyKey: dto.idempotencyKey ?? (idemHeader || undefined) });
  }

  @Post('featured/:id/receipt')
  @HttpCode(HttpStatus.OK)
  @UserThrottle(WRITE)
  featuredReceipt(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SubscriptionReceiptDto) {
    return this.featured.submitReceipt(userId, id, dto);
  }

  @Post('featured/:id/cancel')
  @HttpCode(HttpStatus.OK)
  cancelFeatured(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.featured.cancel(userId, id);
  }

  @MemberAccess('requests.respond')
  @Get('deals')
  @ApiOperation({ summary: 'Requests whose customer confirmed buying from me («صفقات مؤكدة»)' })
  async myDeals(@CurrentUser('id') userId: string, @Query() q: PageQueryDto) {
    return this.deals.traderDeals(await this.market.traderIdFor(userId), q);
  }
}

/** Admin: profit switch settings, subscriptions, deals/GMV, price intelligence. */
@ApiTags('admin')
@Controller('admin/market')
@UseInterceptors(SignMarketMediaInterceptor)
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@ApiBearerAuth()
export class MarketCompleteAdminController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly subs: MarketSubscriptionsService,
    private readonly deals: MarketDealsService,
    private readonly prices: MarketPriceIntelService,
    private readonly insights: MarketInsightsService,
    private readonly featured: MarketFeaturedService,
  ) {}

  @Get('settings')
  @ApiOperation({ summary: 'Open-market profit switch (phase OPEN | QUOTA | SUBSCRIPTION) and rescue hours' })
  settings() {
    return readMarketSettingsForAdmin(this.prisma);
  }

  @Patch('settings')
  saveSettings(@Body() dto: MarketSettingsDto, @CurrentUser('id') adminId: string) {
    return writeMarketSettings(this.prisma, dto, adminId);
  }

  @Get('subscriptions')
  subscriptions(@Query() q: MarketSubscriptionsQueryDto) {
    return this.subs.adminList(q);
  }

  @Get('subscribers')
  @ApiOperation({ summary: 'Traders subscribed (or exempt) right now' })
  subscribers() {
    return this.subs.adminSubscribers();
  }

  @Post('subscriptions/:id/approve')
  @HttpCode(HttpStatus.OK)
  approve(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') adminId: string) {
    return this.subs.approve(id, adminId);
  }

  @Post('subscriptions/:id/reject')
  @HttpCode(HttpStatus.OK)
  reject(@Param('id', ParseUUIDPipe) id: string, @Body() dto: RejectSubscriptionDto, @CurrentUser('id') adminId: string) {
    return this.subs.reject(id, adminId, dto.reason);
  }

  // ── «ظهور مميز» ──

  @Get('featured')
  @ApiOperation({ summary: 'Featured placements by status (default: receipts to review); `enabled` = the switch' })
  featuredList(@Query() q: FeaturedQueryDto) {
    return this.featured.adminList(q);
  }

  @Post('featured')
  @ApiOperation({ summary: 'Feature a trader in a category for N months, free (works while the switch is off, for testing)' })
  featuredCreate(@Body() dto: AdminCreateFeaturedDto, @CurrentUser('id') adminId: string) {
    return this.featured.adminCreate(dto, adminId);
  }

  @Post('featured/:id/approve')
  @HttpCode(HttpStatus.OK)
  featuredApprove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') adminId: string) {
    return this.featured.approve(id, adminId);
  }

  @Post('featured/:id/reject')
  @HttpCode(HttpStatus.OK)
  featuredReject(@Param('id', ParseUUIDPipe) id: string, @Body() dto: RejectSubscriptionDto, @CurrentUser('id') adminId: string) {
    return this.featured.reject(id, adminId, dto.reason);
  }

  @Post('featured/:id/end')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'End a placement now (no automatic refund)' })
  featuredEnd(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') adminId: string) {
    return this.featured.adminEnd(id, adminId);
  }

  @Patch('traders/:id/plan')
  @ApiOperation({ summary: "Set a trader's market tier (EXEMPT: never limited)" })
  setTier(@Param('id', ParseUUIDPipe) id: string, @Body() dto: TraderPlanDto) {
    return this.subs.setTier(id, dto.tier);
  }

  @Get('traders/:id/plan')
  traderPlan(@Param('id', ParseUUIDPipe) id: string) {
    return this.insights.usage(id);
  }

  @Get('deals')
  @ApiOperation({ summary: 'Deal answers (open + used), newest first' })
  dealsList(@Query() q: DealsQueryDto) {
    return this.deals.adminList(q);
  }

  @Get('deals/kpis')
  @ApiOperation({ summary: 'GMV (self-reported), conversion and answer rate for a date range and country' })
  dealsKpis(@Query() q: RangeQueryDto) {
    return this.deals.kpis(q);
  }

  @Get('prices')
  @ApiOperation({ summary: 'Price intelligence: per part name (or catalog item / free text) count, min/median/max unit price; key = drill-down' })
  priceStats(@Query() q: PriceQueryDto) {
    return this.prices.stats(q);
  }

  @Get('prices/export')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="montra-market-prices.csv"')
  @ApiOperation({ summary: 'The same as CSV (groups, or the points of one group with key)' })
  priceCsv(@Query() q: PriceQueryDto) {
    return this.prices.csv(q);
  }
}
