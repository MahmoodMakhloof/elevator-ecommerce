import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { PilotGate } from '../ops/pilot.guard';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../common/guards/optional-jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { Public } from '../common/decorators/public.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { UserThrottle, UserThrottleGuard } from '../common/throttle/user-throttle.guard';
import { revealThrottle } from '../common/throttle/reveal-throttle';
import {
  AdminFeatureDto,
  AdminFraudDto,
  AdminKpisDto,
  AdminListingsDto,
  AdminMuteDto,
  AdminReasonDto,
  AdminReportsDto,
  AdminReviewsDto,
  AdminWantedDto,
  BrowseListingsDto,
  BrowseWantedDto,
  UsedAlternativesDto,
  CategoryDto,
  CreateListingDto,
  CreateUsedReportDto,
  CreateWantedDto,
  ListingStatusDto,
  MyListingsDto,
  PageDto,
  ReorderCategoriesDto,
  ResolveUsedReportDto,
  ReviewDto,
  ReviewVisibilityDto,
  UpdateCategoryDto,
  UpdateListingDto,
  WantedReplyDto,
} from './dto/used-market.dto';
import { PRICE_MODES, USED_CONDITIONS } from './used-policy';
import { UsedMarketService } from './used-market.service';
import { UsedWantedService } from './used-wanted.service';
import { UsedAdminService } from './used-admin.service';
import { UsedStoreLinkService } from './used-store-link.service';

const READ = { limit: 120, ttl: 60_000, name: 'used-read' };
const WRITE = { limit: 30, ttl: 60_000, name: 'used-write' };
const POST = { limit: 20, ttl: 3_600_000, name: 'used-post' };
const REVEAL = revealThrottle('used-reveal');

type Me = { id: string; role: string } | undefined;

/** Public: browse, listing pages, seller pages, sitemap. Signed-in callers get their favorite/reveal state. */
@ApiTags('used-market')
@Controller('used')
@Public()
@UseGuards(OptionalJwtAuthGuard)
export class UsedPublicController {
  constructor(
    private readonly market: UsedMarketService,
    private readonly storeLink: UsedStoreLinkService,
  ) {}

  @Get('meta')
  @ApiOperation({ summary: 'Categories, conditions, price modes and the public settings' })
  async meta() {
    const [s, categories] = await Promise.all([this.market.settings(), this.market.categories()]);
    return {
      categories,
      conditions: USED_CONDITIONS,
      priceModes: PRICE_MODES,
      enabled: s.enabled,
      listingDays: s.listingDays,
      safetyPolicy: s.safetyPolicy,
      maxActive: s.maxActive,
      postsPerDay: s.postsPerDay,
      featuredEnabled: s.featuredEnabled,
      featuredPrice: s.featuredPrice,
      featuredDays: s.featuredDays,
    };
  }

  @Get('categories')
  @ApiOperation({ summary: 'Active used-market categories in the admin order' })
  categories() {
    return this.market.categories();
  }

  @Get('listings')
  @ApiOperation({ summary: 'Search listings (q, categoryId, brand, condition, minPrice, maxPrice, countryCode, regionId, sellerId, sort)' })
  browse(@Query() q: BrowseListingsDto, @CurrentUser() me: Me) {
    return this.market.browse(q, me);
  }

  @Get('alternatives')
  @ApiOperation({ summary: 'Store ↔ used link: approved used listings standing in for a store product — only when the product is unavailable' })
  alternatives(@Query() q: UsedAlternativesDto, @CurrentUser() me: Me) {
    return this.storeLink.alternativesForItem(q.itemId, q.countryCode?.toUpperCase(), me);
  }

  @Get('listings/:id/new-equivalent')
  @ApiOperation({ summary: 'Store ↔ used link: the in-stock new store product matching a used listing (customer price, no supplier data)' })
  newEquivalent(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() me: Me) {
    return this.storeLink.newEquivalentForListing(id, me);
  }

  @Get('listings/:id')
  @ApiOperation({ summary: 'A listing (contacts in the text masked until «تواصل»; no contact data)' })
  detail(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() me: Me) {
    return this.market.detail(id, me);
  }

  @Get('sellers/:userId')
  @ApiOperation({ summary: 'Seller page: badge, rating, live listings, reviews (no contact data)' })
  seller(@Param('userId', ParseUUIDPipe) userId: string, @CurrentUser() me: Me) {
    return this.market.sellerPage(userId, me);
  }

  @Get('sitemap')
  @ApiOperation({ summary: 'Visible listing ids for the storefront sitemap' })
  sitemap() {
    return this.market.sitemap();
  }
}

/** Signed-in buyers and sellers (customers, technicians, companies, providers, traders, factories). */
@ApiTags('used-market')
@Controller('used')
@SkipThrottle()
@UseGuards(JwtAuthGuard, RolesGuard, UserThrottleGuard)
@UserThrottle(READ)
@Roles('CUSTOMER', 'TRADER', 'CABIN_MANUFACTURER')
@ApiBearerAuth()
export class UsedMarketController {
  constructor(
    private readonly market: UsedMarketService,
    private readonly wanted: UsedWantedService,
  ) {}

  @Get('me/eligibility')
  eligibility(@CurrentUser('id') userId: string) {
    return this.market.eligibility(userId);
  }

  @Get('me/listings')
  mine(@CurrentUser('id') userId: string, @Query() q: MyListingsDto) {
    return this.market.mine(userId, q);
  }

  @Get('me/favorites')
  favorites(@CurrentUser('id') userId: string, @Query() q: PageDto) {
    return this.market.favorites(userId, q);
  }

  @Get('me/contacts')
  @ApiOperation({ summary: 'Sellers I contacted (listings and wanted-ad replies), with rating state' })
  contacts(@CurrentUser('id') userId: string, @Query() q: PageDto) {
    return this.market.myContacts(userId, q);
  }

  @Get('me/listings/:id/buyers')
  @ApiOperation({ summary: 'People who revealed my number on this listing: pick the buyer when marking it «مباع» (buyerRevealId)' })
  buyers(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.market.listingBuyers(userId, id);
  }

  @PilotGate('used')
  @Post('listings')
  @UserThrottle(POST)
  @ApiOperation({ summary: 'Create a listing (anyone; safety categories wait for admin review, or are refused by policy)' })
  create(@CurrentUser('id') userId: string, @Body() dto: CreateListingDto) {
    return this.market.create(userId, dto);
  }

  @Patch('listings/:id')
  @UserThrottle(WRITE)
  update(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateListingDto) {
    return this.market.update(userId, id, dto);
  }

  @Post('listings/:id/status')
  @HttpCode(HttpStatus.OK)
  @UserThrottle(WRITE)
  @ApiOperation({ summary: 'ACTIVE ↔ RESERVED, → SOLD («تم البيع», optional soldPrice + buyerRevealId | soldOutside)' })
  status(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ListingStatusDto) {
    return this.market.setStatus(userId, id, dto);
  }

  @Post('listings/:id/renew')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '«إعادة النشر»: a sold or expired listing goes live again; a live one gets a fresh expiry' })
  @UserThrottle(WRITE)
  renew(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.market.renew(userId, id);
  }

  @Delete('listings/:id')
  @UserThrottle(WRITE)
  remove(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.market.remove(userId, id);
  }

  @Post('listings/:id/favorite')
  @HttpCode(HttpStatus.OK)
  @UserThrottle(WRITE)
  favorite(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.market.favorite(userId, id);
  }

  @Delete('listings/:id/favorite')
  @UserThrottle(WRITE)
  unfavorite(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.market.unfavorite(userId, id);
  }

  @Post('listings/:id/contact')
  @HttpCode(HttpStatus.OK)
  @UserThrottle(REVEAL)
  @ApiOperation({ summary: '«تواصل»: the seller phone/WhatsApp, unmasked text and documents; records the reveal' })
  contact(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.market.reveal(userId, id);
  }

  @Post('reveals/:id/review')
  @HttpCode(HttpStatus.OK)
  @UserThrottle(WRITE)
  @ApiOperation({ summary: 'Rate the seller (from 24 h after the reveal; one per reveal)' })
  review(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReviewDto) {
    return this.market.review(userId, id, dto);
  }

  @Post('reports')
  @UserThrottle({ limit: 10, ttl: 3_600_000, name: 'used-report' })
  @ApiOperation({ summary: 'Report a listing, a seller or a wanted ad' })
  report(@CurrentUser('id') userId: string, @Body() dto: CreateUsedReportDto) {
    return this.market.report(userId, dto);
  }

  // ── «مطلوب» ───────────────────────────────────────────────────────────────

  @Get('wanted')
  @ApiOperation({ summary: 'Open wanted ads (matching=1: those that fit my listings/categories)' })
  wantedBrowse(@CurrentUser('id') userId: string, @Query() q: BrowseWantedDto) {
    return this.wanted.browse(userId, q);
  }

  @Get('wanted/mine')
  wantedMine(@CurrentUser('id') userId: string, @Query() q: PageDto) {
    return this.wanted.mine(userId, q);
  }

  @Get('wanted/replies/mine')
  myReplies(@CurrentUser('id') userId: string, @Query() q: PageDto) {
    return this.wanted.myReplies(userId, q);
  }

  @PilotGate('used')
  @Post('wanted')
  @UserThrottle(POST)
  wantedCreate(@CurrentUser('id') userId: string, @Body() dto: CreateWantedDto) {
    return this.wanted.create(userId, dto);
  }

  @Post('wanted/replies/:replyId/contact')
  @HttpCode(HttpStatus.OK)
  @UserThrottle(REVEAL)
  @ApiOperation({ summary: '«تواصل» with a seller who replied to my wanted ad (recorded as a reveal)' })
  wantedContact(@CurrentUser('id') userId: string, @Param('replyId', ParseUUIDPipe) replyId: string) {
    return this.wanted.revealReply(userId, replyId);
  }

  @Get('wanted/:id')
  wantedDetail(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.wanted.detail(userId, id);
  }

  @Post('wanted/:id/close')
  @HttpCode(HttpStatus.OK)
  @UserThrottle(WRITE)
  wantedClose(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.wanted.close(userId, id);
  }

  @Post('wanted/:id/replies')
  @HttpCode(HttpStatus.OK)
  @UserThrottle(WRITE)
  @ApiOperation({ summary: 'Reply with one of my live listings and/or a short note (resending edits it)' })
  wantedReply(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: WantedReplyDto) {
    return this.wanted.reply(userId, id, dto);
  }
}

/** Admin moderation, reports, sellers, KPIs. */
@ApiTags('admin')
@Controller('admin/used')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@ApiBearerAuth()
export class UsedAdminController {
  constructor(private readonly admin: UsedAdminService) {}

  @Get('categories')
  categories() {
    return this.admin.categoriesAll();
  }

  @Post('categories')
  createCategory(@Body() dto: CategoryDto) {
    return this.admin.createCategory(dto);
  }

  @Post('categories/reorder')
  @HttpCode(HttpStatus.OK)
  reorder(@Body() dto: ReorderCategoriesDto) {
    return this.admin.reorderCategories(dto.ids);
  }

  @Patch('categories/:id')
  updateCategory(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateCategoryDto) {
    return this.admin.updateCategory(id, dto);
  }

  @Delete('categories/:id')
  @ApiOperation({ summary: 'Delete an unused category (used ones: PATCH isActive=false)' })
  deleteCategory(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.deleteCategory(id);
  }

  @Get('listings')
  listings(@Query() q: AdminListingsDto) {
    return this.admin.listings(q);
  }

  @Get('listings/:id')
  listing(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.listing(id);
  }

  @Post('listings/:id/approve')
  @HttpCode(HttpStatus.OK)
  approve(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') adminId: string) {
    return this.admin.approve(id, adminId);
  }

  @Post('listings/:id/reject')
  @HttpCode(HttpStatus.OK)
  reject(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AdminReasonDto, @CurrentUser('id') adminId: string) {
    return this.admin.reject(id, adminId, dto.reason);
  }

  @Post('listings/:id/hide')
  @HttpCode(HttpStatus.OK)
  hide(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AdminReasonDto, @CurrentUser('id') adminId: string) {
    return this.admin.hide(id, adminId, dto.reason);
  }

  @Post('listings/:id/unhide')
  @HttpCode(HttpStatus.OK)
  unhide(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.unhide(id);
  }

  @Post('listings/:id/fraud')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Mark fraud: hidden + flagged; muteSeller mutes the seller too' })
  fraud(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AdminFraudDto, @CurrentUser('id') adminId: string) {
    return this.admin.fraud(id, adminId, dto);
  }

  @Post('listings/:id/feature')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Featured flag for N days (0 removes). Monetization later: no payment yet.' })
  feature(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AdminFeatureDto) {
    return this.admin.feature(id, dto.days);
  }

  @Get('sellers/muted')
  muted() {
    return this.admin.muted();
  }

  @Post('sellers/:userId/mute')
  @HttpCode(HttpStatus.OK)
  mute(@Param('userId', ParseUUIDPipe) userId: string, @Body() dto: AdminMuteDto, @CurrentUser('id') adminId: string) {
    return this.admin.mute(userId, adminId, dto.reason, dto.until);
  }

  @Post('sellers/:userId/unmute')
  @HttpCode(HttpStatus.OK)
  unmute(@Param('userId', ParseUUIDPipe) userId: string) {
    return this.admin.unmute(userId);
  }

  @Get('wanted')
  wanted(@Query() q: AdminWantedDto) {
    return this.admin.wantedList(q);
  }

  @Get('wanted/:id')
  wantedDetail(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') adminId: string) {
    return this.admin.wantedDetail(id, adminId);
  }

  @Post('wanted/:id/hide')
  @HttpCode(HttpStatus.OK)
  hideWanted(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AdminReasonDto, @CurrentUser('id') adminId: string) {
    return this.admin.hideWanted(id, adminId, dto.reason);
  }

  @Post('wanted/:id/unhide')
  @HttpCode(HttpStatus.OK)
  unhideWanted(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.unhideWanted(id);
  }

  @Get('reviews')
  reviews(@Query() q: AdminReviewsDto) {
    return this.admin.reviews(q);
  }

  @Patch('reviews/:id/visibility')
  reviewVisibility(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ReviewVisibilityDto) {
    return this.admin.setReviewVisibility(id, dto.isPublic);
  }

  @Get('reports')
  reports(@Query() q: AdminReportsDto) {
    return this.admin.reports(q);
  }

  @Post('reports/:id/resolve')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'DISMISS | NONE | HIDE_CONTENT | MUTE_SELLER | MARK_FRAUD | HIDE_REVIEW' })
  resolve(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ResolveUsedReportDto, @CurrentUser('id') adminId: string) {
    return this.admin.resolve(id, adminId, dto);
  }

  @Get('kpis')
  kpis(@Query() q: AdminKpisDto) {
    return this.admin.kpis(q);
  }
}
