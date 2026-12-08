import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../common/guards/optional-jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { UserThrottle, UserThrottleGuard } from '../common/throttle/user-throttle.guard';
import { revealThrottle } from '../common/throttle/reveal-throttle';
import { localeFromHeader } from '../i18n/i18n';
import { ServiceJobsDispatcher } from '../service-jobs/service-jobs.dispatcher';
import { ServiceJobsService } from '../service-jobs/service-jobs.service';
import { ServiceDealsService } from '../service-jobs/service-deals.service';
import { ServiceContractsService } from '../service-jobs/service-contracts.service';
import { AnswerDealDto } from '../service-jobs/dto/contracts.dto';
import { ProviderInboxQueryDto, SubmitServiceOfferDto } from '../service-jobs/dto/service-jobs.dto';
import {
  AdminJobsQueryDto,
  AdminKpisQueryDto,
  AdminMuteDto,
  AdminProviderSettingsDto,
  AdminProvidersQueryDto,
  AdminReasonDto,
  AdminReportsQueryDto,
  AdminReviewVisibilityDto,
  AdminReviewsQueryDto,
  AdminSubscriptionsQueryDto,
  AdminTierDto,
  AdminHideWorkPhotoDto,
  SaveProviderWorkDto,
  CategoriesQueryDto,
  CreateServiceCategoryDto,
  CreateServiceReportDto,
  CreateSubscriptionDto,
  DirectoryQueryDto,
  PageQueryDto,
  RateProviderDto,
  ResolveServiceReportDto,
  SubscriptionReceiptDto,
  UpdateServiceCategoryDto,
  UpsertProviderProfileDto,
} from './dto/providers.dto';
import { ServiceCategoriesService } from './service-categories';
import { ProviderWorksService } from './provider-works';
import { ProviderSubscriptionsService } from './provider-subscriptions.service';
import { ProvidersAdminService } from './providers-admin.service';
import { ProvidersService } from './providers.service';
import { ServiceReportsService } from './service-reports.service';

/** Same per-user limits as the open market (carrier NAT: never per IP for signed-in users). */
const READ = { limit: 120, ttl: 60_000, name: 'services-read' };
const WRITE = { limit: 30, ttl: 60_000, name: 'services-write' };
const CONTACT = revealThrottle('services-contact');
const REPORT = { limit: 10, ttl: 3_600_000, name: 'services-report' };

/** Admin-managed service categories (elevator work and related trades), grouped. */
@ApiTags('providers')
@Controller('service-categories')
@Public()
export class ServiceCategoriesPublicController {
  constructor(private readonly categories: ServiceCategoriesService) {}

  @Get()
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  @ApiOperation({ summary: 'Active categories (optionally only those offered in a country), ordered by group' })
  list(@Query() q: CategoriesQueryDto) {
    return this.categories.publicList(q.countryCode);
  }
}

/** Public directory of verified technicians and companies (phones never public). */
@ApiTags('providers')
@Controller('providers')
@Public()
export class ProvidersPublicController {
  constructor(
    private readonly providers: ProvidersService,
    private readonly deals: ServiceDealsService,
  ) {}

  @Get()
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  @ApiOperation({ summary: 'Directory: filter by country/region, service, brand, kind, rating; ranked' })
  directory(@Query() q: DirectoryQueryDto, @Headers('accept-language') lang?: string) {
    return this.providers.directory(q, localeFromHeader(lang) ?? 'ar');
  }

  @Get('sitemap')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({ summary: 'Listed provider ids with their last change (storefront sitemap)' })
  sitemap() {
    return this.providers.sitemap();
  }

  @Get(':id')
  @UseGuards(OptionalJwtAuthGuard)
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  @ApiOperation({ summary: 'A provider profile with recent reviews; signed in: my contact/rating state' })
  async profile(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') viewerId?: string) {
    const p = await this.providers.publicProfile(id, viewerId ?? null);
    // Signed in: my «اتفقت مع مين؟» state for my latest profile contact.
    if (viewerId && p.me) return { ...p, me: { ...(p.me as object), deal: await this.deals.forProfile(viewerId, id).catch(() => null) } };
    return p;
  }

  @Get(':id/reviews')
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  @ApiOperation({ summary: 'Public reviews of a provider, newest first' })
  reviews(@Param('id', ParseUUIDPipe) id: string, @Query() q: PageQueryDto) {
    return this.providers.publicReviews(id, q);
  }
}

/** Signed-in customers: contact a provider from its profile, and rate it. */
@ApiTags('providers')
@Controller('providers')
@SkipThrottle()
@UseGuards(JwtAuthGuard, RolesGuard, UserThrottleGuard)
@UserThrottle(WRITE)
@Roles('CUSTOMER', 'TRADER', 'CABIN_MANUFACTURER')
@ApiBearerAuth()
export class ProvidersCustomerController {
  constructor(
    private readonly providers: ProvidersService,
    private readonly deals: ServiceDealsService,
  ) {}

  @Post(':id/contact')
  @HttpCode(HttpStatus.OK)
  @UserThrottle(CONTACT)
  @ApiOperation({ summary: "The provider's phone and WhatsApp (recorded as a contact; a rating is allowed after it)" })
  contact(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.providers.contactFromProfile(userId, id);
  }

  @Post(':id/review')
  @ApiOperation({ summary: 'Rate a provider I contacted from its profile (24 h after the contact)' })
  rate(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RateProviderDto) {
    return this.providers.rateFromProfile(userId, id, dto);
  }

  @Post('reveals/:revealId/deal')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Answer «اتفقت مع مين؟ بكام؟» for one of my contacts (profile or job)' })
  answerDeal(@CurrentUser('id') userId: string, @Param('revealId', ParseUUIDPipe) revealId: string, @Body() dto: AnswerDealDto) {
    return this.deals.answerForReveal(userId, revealId, dto);
  }

  @Post('reveals/:revealId/review')
  @ApiOperation({ summary: 'Rate the provider of one of my contacts (job offer or profile)' })
  rateReveal(@CurrentUser('id') userId: string, @Param('revealId', ParseUUIDPipe) revealId: string, @Body() dto: RateProviderDto) {
    return this.providers.rateReveal(userId, revealId, dto);
  }
}

/** The provider's own side (business app «خدمات» mode, web /provider): profile, jobs, offers, plan. */
@ApiTags('provider')
@Controller('provider')
@SkipThrottle()
@UseGuards(JwtAuthGuard, RolesGuard, UserThrottleGuard)
@UserThrottle(READ)
@Roles('CUSTOMER', 'TRADER', 'CABIN_MANUFACTURER')
@ApiBearerAuth()
export class ProviderSelfController {
  constructor(
    private readonly providers: ProvidersService,
    private readonly jobs: ServiceJobsService,
    private readonly dispatcher: ServiceJobsDispatcher,
    private readonly subscriptions: ProviderSubscriptionsService,
    private readonly works: ProviderWorksService,
  ) {}

  @Get('works')
  @ApiOperation({ summary: '«أعمال سابقة»: my proof photos per service (with moderation state)' })
  myWorks(@CurrentUser('id') userId: string) {
    return this.works.mine(userId);
  }

  @Put('works/:categoryId')
  @UserThrottle(WRITE)
  @ApiOperation({ summary: 'Replace the caption and photos (≤ 8, our uploads) of one service I offer; empty removes it' })
  saveWork(@CurrentUser('id') userId: string, @Param('categoryId', ParseUUIDPipe) categoryId: string, @Body() dto: SaveProviderWorkDto) {
    return this.works.save(userId, categoryId, dto);
  }

  @Delete('works/:categoryId')
  @UserThrottle(WRITE)
  @ApiOperation({ summary: 'Remove the «أعمال سابقة» of one service' })
  removeWork(@CurrentUser('id') userId: string, @Param('categoryId', ParseUUIDPipe) categoryId: string) {
    return this.works.remove(userId, categoryId);
  }

  @Get('me')
  @ApiOperation({ summary: 'Am I a verified pro, my profile (moderation state), phase and quota' })
  me(@CurrentUser('id') userId: string) {
    return this.providers.me(userId);
  }

  @Put('profile')
  @UserThrottle(WRITE)
  @ApiOperation({ summary: 'Create or update my public profile (verified technicians/companies only)' })
  async upsert(@CurrentUser('id') userId: string, @Body() dto: UpsertProviderProfileDto) {
    const res = await this.providers.upsertProfile(userId, dto);
    // Matching open jobs appear in my inbox (no notice per job).
    await this.dispatcher.backfill(res.id).catch(() => 0);
    return res;
  }

  @Get('stats')
  @ApiOperation({ summary: 'My numbers (30 days): jobs received, offers, contacts, response rate, rating' })
  stats(@CurrentUser('id') userId: string) {
    return this.jobs.providerStats(userId);
  }

  @Get('reviews')
  @ApiOperation({ summary: 'Reviews of my profile' })
  reviews(@CurrentUser('id') userId: string, @Query() q: PageQueryDto) {
    return this.providers.myReviews(userId, q);
  }

  @Get('jobs')
  @ApiOperation({ summary: 'Jobs sent to me (tab: new | offered | closed | history)' })
  inbox(@CurrentUser('id') userId: string, @Query() q: ProviderInboxQueryDto) {
    return this.jobs.providerInbox(userId, q);
  }

  @Get('jobs/:id')
  @ApiOperation({ summary: 'One job (marks it seen); the customer stays anonymous' })
  job(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.jobs.providerGetJob(userId, id);
  }

  @Put('jobs/:id/offer')
  @UserThrottle(WRITE)
  @ApiOperation({ summary: 'Send or update my offer (visit fee and/or estimate, availability, note)' })
  offer(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SubmitServiceOfferDto) {
    return this.jobs.submitOffer(userId, id, dto);
  }

  @Delete('jobs/:id/offer')
  @UserThrottle(WRITE)
  @ApiOperation({ summary: 'Withdraw my offer' })
  withdraw(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.jobs.withdrawOffer(userId, id);
  }

  @Post('jobs/:id/decline')
  @HttpCode(HttpStatus.OK)
  @UserThrottle(WRITE)
  @ApiOperation({ summary: 'Not available for this job' })
  decline(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.jobs.declineJob(userId, id);
  }

  @Get('subscription')
  @ApiOperation({ summary: 'My plan: phase, price for my country, status, payment methods, history' })
  plan(@CurrentUser('id') userId: string) {
    return this.subscriptions.plan(userId);
  }

  @Post('subscription')
  @UserThrottle(WRITE)
  @ApiOperation({ summary: 'Subscribe: WALLET (instant) or BANK_TRANSFER (then attach the receipt)' })
  subscribe(@CurrentUser('id') userId: string, @Body() dto: CreateSubscriptionDto, @Headers('idempotency-key') idemHeader?: string) {
    // Body key wins; the Idempotency-Key header is the same thing for clients that prefer it.
    return this.subscriptions.create(userId, { ...dto, idempotencyKey: dto.idempotencyKey ?? (idemHeader || undefined) });
  }

  @Post('subscription/:id/receipt')
  @HttpCode(HttpStatus.OK)
  @UserThrottle(WRITE)
  @ApiOperation({ summary: 'Attach the bank-transfer receipt (from POST /upload/receipt)' })
  receipt(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SubscriptionReceiptDto) {
    return this.subscriptions.submitReceipt(userId, id, dto);
  }

  @Post('subscription/:id/cancel')
  @HttpCode(HttpStatus.OK)
  @UserThrottle(WRITE)
  @ApiOperation({ summary: 'Cancel a pending bank-transfer subscription' })
  cancel(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.subscriptions.cancel(userId, id);
  }
}

/** Reports (both sides). */
@ApiTags('providers')
@Controller('service-reports')
@SkipThrottle()
@UseGuards(JwtAuthGuard, RolesGuard, UserThrottleGuard)
@UserThrottle(REPORT)
@Roles('CUSTOMER', 'TRADER', 'CABIN_MANUFACTURER')
@ApiBearerAuth()
export class ServiceReportsController {
  constructor(private readonly reports: ServiceReportsService) {}

  @Post()
  @ApiOperation({ summary: 'Report an offer/provider (customer) or a job/customer (provider)' })
  create(@CurrentUser('id') userId: string, @Body() dto: CreateServiceReportDto) {
    return this.reports.create(userId, dto);
  }
}

/** Admin: providers, jobs, offers, reviews, reports, settings (phases) and KPIs. */
@ApiTags('admin')
@Controller('admin/services')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@ApiBearerAuth()
export class ProvidersAdminController {
  constructor(
    private readonly admin: ProvidersAdminService,
    private readonly reports: ServiceReportsService,
    private readonly categories: ServiceCategoriesService,
    private readonly contracts: ServiceContractsService,
    private readonly deals: ServiceDealsService,
    private readonly works: ProviderWorksService,
  ) {}

  @Get('works')
  @ApiOperation({ summary: '«أعمال سابقة» of a user (verification review), hidden photos included' })
  userWorks(@Query('userId', ParseUUIDPipe) userId: string) {
    return this.works.adminFor(userId);
  }

  @Post('works/photos/:id/hide')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Hide an inappropriate «أعمال سابقة» photo (never public again until unhidden)' })
  hideWorkPhoto(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') adminId: string, @Body() dto: AdminHideWorkPhotoDto) {
    return this.works.adminHidePhoto(id, adminId, dto.reason);
  }

  @Post('works/photos/:id/unhide')
  @HttpCode(HttpStatus.OK)
  unhideWorkPhoto(@Param('id', ParseUUIDPipe) id: string) {
    return this.works.adminUnhidePhoto(id);
  }

  @Get('categories')
  @ApiOperation({ summary: 'All service categories (active or not) with usage counts' })
  categoriesList() {
    return this.categories.adminList();
  }

  @Post('categories')
  createCategory(@Body() dto: CreateServiceCategoryDto) {
    return this.categories.create(dto);
  }

  @Patch('categories/:id')
  updateCategory(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateServiceCategoryDto) {
    return this.categories.update(id, dto);
  }

  @Delete('categories/:id')
  @ApiOperation({ summary: 'Delete an unused category (409 CATEGORY_IN_USE: deactivate it instead)' })
  deleteCategory(@Param('id', ParseUUIDPipe) id: string) {
    return this.categories.remove(id);
  }

  @Get('providers')
  providers(@Query() q: AdminProvidersQueryDto) {
    return this.admin.list(q);
  }

  @Get('providers/:id')
  provider(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.get(id);
  }

  @Post('providers/:id/mute')
  @HttpCode(HttpStatus.OK)
  mute(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AdminMuteDto) {
    return this.admin.mute(id, dto.reason, dto.until);
  }

  @Post('providers/:id/unmute')
  @HttpCode(HttpStatus.OK)
  unmute(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.unmute(id);
  }

  @Post('providers/:id/hide')
  @HttpCode(HttpStatus.OK)
  hide(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AdminReasonDto, @CurrentUser('id') adminId: string) {
    return this.admin.hideProvider(id, adminId, dto.reason);
  }

  @Post('providers/:id/unhide')
  @HttpCode(HttpStatus.OK)
  unhide(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.unhideProvider(id);
  }

  @Patch('providers/:id/tier')
  tier(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AdminTierDto) {
    return this.admin.setTier(id, dto);
  }

  @Get('jobs')
  jobs(@Query() q: AdminJobsQueryDto) {
    return this.admin.jobs(q);
  }

  @Get('jobs/:id')
  job(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.job(id);
  }

  @Post('jobs/:id/hide')
  @HttpCode(HttpStatus.OK)
  hideJob(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AdminReasonDto, @CurrentUser('id') adminId: string) {
    return this.admin.hideJob(id, adminId, dto.reason);
  }

  @Post('jobs/:id/unhide')
  @HttpCode(HttpStatus.OK)
  unhideJob(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.unhideJob(id);
  }

  @Post('jobs/:id/close')
  @HttpCode(HttpStatus.OK)
  closeJob(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.closeJob(id);
  }

  @Post('offers/:id/hide')
  @HttpCode(HttpStatus.OK)
  hideOffer(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AdminReasonDto, @CurrentUser('id') adminId: string) {
    return this.admin.hideOffer(id, adminId, dto.reason);
  }

  @Post('offers/:id/unhide')
  @HttpCode(HttpStatus.OK)
  unhideOffer(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.unhideOffer(id);
  }

  @Get('reviews')
  reviewsList(@Query() q: AdminReviewsQueryDto) {
    return this.admin.reviews(q);
  }

  @Patch('reviews/:id/visibility')
  reviewVisibility(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AdminReviewVisibilityDto) {
    return this.admin.setReviewVisibility(id, dto.isPublic);
  }

  @Get('reports')
  reportsList(@Query() q: AdminReportsQueryDto) {
    return this.reports.adminList(q);
  }

  @Post('reports/:id/resolve')
  @HttpCode(HttpStatus.OK)
  resolve(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ResolveServiceReportDto, @CurrentUser('id') adminId: string) {
    return this.reports.resolve(id, adminId, dto);
  }

  @Get('settings')
  @ApiOperation({ summary: 'Phase (OPEN | SUBSCRIPTION; a stored BOOKING reads as OPEN), free jobs per month, prices per country, job TTL' })
  settings() {
    return this.admin.settings();
  }

  @Put('settings')
  updateSettings(@Body() dto: AdminProviderSettingsDto, @CurrentUser('id') adminId: string) {
    return this.admin.updateSettings(dto, adminId);
  }

  @Get('kpis')
  @ApiOperation({ summary: 'Services KPIs + maintenance contracts + deal confirmation («اتفقت مع مين؟») for a range' })
  async kpis(@Query() q: AdminKpisQueryDto) {
    const base = await this.admin.kpis(q);
    const range = { from: base.range.from, to: base.range.to, countryCode: q.countryCode };
    const [contracts, deals, trust] = await Promise.all([this.contracts.kpis(range), this.deals.kpis(range), this.admin.trustKpis(q.countryCode)]);
    return { ...base, contracts, deals, trust };
  }
}

/** Finance/admin: bank-transfer receipts for provider subscriptions. */
@ApiTags('admin')
@Controller('admin/services/subscriptions')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN', 'FINANCE')
@ApiBearerAuth()
export class ProviderSubscriptionsAdminController {
  constructor(private readonly subscriptions: ProviderSubscriptionsService) {}

  @Get()
  list(@Query() q: AdminSubscriptionsQueryDto) {
    return this.subscriptions.adminList(q);
  }

  @Post(':id/approve')
  @HttpCode(HttpStatus.OK)
  approve(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') adminId: string) {
    return this.subscriptions.approve(id, adminId);
  }

  @Post(':id/reject')
  @HttpCode(HttpStatus.OK)
  reject(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AdminReasonDto, @CurrentUser('id') adminId: string) {
    return this.subscriptions.reject(id, adminId, dto.reason);
  }
}
