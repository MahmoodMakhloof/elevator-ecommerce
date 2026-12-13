import { MemberAccess } from '../business/member-access';
import { PilotGate } from '../ops/pilot.guard';
import { DeclineRequestDto, TraderDealReportDto } from './dto/seller-ops.dto';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Optional,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Request, Response } from 'express';
import { AttributionService } from '../growth/attribution.service';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { UserThrottle, UserThrottleGuard } from '../common/throttle/user-throttle.guard';
import { revealThrottle } from '../common/throttle/reveal-throttle';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';
import { OpenMarketService } from './open-market.service';
import { ManagedMarketService } from './managed-market.service';
import { TraderReportService } from './trader-report.service';
import { MonthlyReportPrefDto, TraderStatsQueryDto } from './dto/trader-report.dto';
import { PushService, isExpoPushToken } from './push.service';
import { MarketFilesService } from './market-files.service';
import { MARKET_FILE_MAX_BYTES, MARKET_MEDIA_MAX_BYTES, contentDisposition } from './market-files';
import { SignMarketMediaInterceptor } from './sign-media.interceptor';
import { TraderLinkService } from './trader-link.service';
import {
  AdminPartRequestQueryDto,
  CreatePartRequestBatchDto,
  CreatePartRequestDto,
  ListQueryDto,
  RateOfferDto,
  RegisterDeviceDto,
  SetServedCountriesDto,
  SetTraderCategoriesDto,
  SubmitOfferDto,
  TraderInboxQueryDto,
  UpdatePartRequestDto,
} from './dto/open-market.dto';

/**
 * Rate limits per signed-in user, not per IP (carrier NAT puts many phones on
 * one address): the global IP throttler is skipped on these controllers and
 * UserThrottleGuard counts per user id. Daily caps on requests/offers are
 * enforced in the service (market-policy.ts).
 */
const MARKET_READ_THROTTLE = { limit: 120, ttl: 60_000, name: 'market-read' };
const MARKET_WRITE_THROTTLE = { limit: 30, ttl: 60_000, name: 'market-write' };
/** «تواصل» hands out a phone number: its own hourly budget (common/throttle/reveal-throttle.ts). */
const REVEAL_THROTTLE = revealThrottle('market-reveal');
/** Posting requests: generous for a technician on a busy day, tight enough to stop bursts. */
const CREATE_THROTTLE = { limit: 20, ttl: 3_600_000, name: 'market-create' };

/** Uploads are heavier than reads: per user, on top of the daily count/size cap in MarketFilesService. */
const FILE_UPLOAD_THROTTLE = { limit: 30, ttl: 3_600_000, name: 'market-file' };

/**
 * Private files for quote requests and offers (Excel/PDF/Word/CSV/images).
 * Upload: customers and traders. Download: the uploader, admins, the request
 * owner and the traders the request was sent to (see MarketFilesService.mayView).
 * Declared before the customer controller so `files` is never read as an id.
 */
@ApiTags('open-market')
@Controller('market/files')
@SkipThrottle()
@UseGuards(JwtAuthGuard, RolesGuard, UserThrottleGuard)
@UserThrottle(MARKET_READ_THROTTLE)
@ApiBearerAuth()
export class MarketFilesController {
  constructor(private readonly files: MarketFilesService) {}

  // A team member naming its business (X-Business-Id) uploads and opens offer files as that business.
  @MemberAccess('requests.respond')
  @Post()
  @Roles('CUSTOMER', 'TRADER', 'CABIN_MANUFACTURER')
  @UserThrottle(FILE_UPLOAD_THROTTLE)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MARKET_FILE_MAX_BYTES, files: 1 } }))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload a private file for a quote request or offer (xlsx, xls, csv, pdf, docx, doc, jpg, png, webp; 10 MB)' })
  upload(@UploadedFile() file: Express.Multer.File, @CurrentUser() user: { id: string }) {
    return this.files.upload(user, file);
  }

  /** Part-request photo, stored privately (security audit 2026-12-07). Send `url` in the request; show `signedUrl`. */
  @Post('photo')
  @Roles('CUSTOMER', 'TRADER', 'CABIN_MANUFACTURER')
  @UserThrottle(FILE_UPLOAD_THROTTLE)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MARKET_MEDIA_MAX_BYTES, files: 1 } }))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload a private part-request photo (jpg, png, webp; 5 MB) → { url, signedUrl, expiresAt }' })
  uploadPhoto(@UploadedFile() file: Express.Multer.File, @CurrentUser() user: { id: string }) {
    return this.files.uploadMedia(user, file, 'photo');
  }

  /** Part-request voice note, stored privately (security audit 2026-12-07). */
  @Post('voice')
  @Roles('CUSTOMER', 'TRADER', 'CABIN_MANUFACTURER')
  @UserThrottle(FILE_UPLOAD_THROTTLE)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MARKET_MEDIA_MAX_BYTES, files: 1 } }))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload a private part-request voice note (M4A/MP4, 3GP, WebM, Ogg, WAV, AAC, MP3; 5 MB) → { url, signedUrl, expiresAt }' })
  uploadVoice(@UploadedFile() file: Express.Multer.File, @CurrentUser() user: { id: string }) {
    return this.files.uploadMedia(user, file, 'voice');
  }

  // A team member naming its business (X-Business-Id) uploads and opens offer files as that business.
  @MemberAccess('requests.respond')
  @Get(':filename')
  @ApiOperation({ summary: 'Download a market file (uploader, admin, request owner, traders it was sent to)' })
  async download(@Param('filename') filename: string, @CurrentUser() user: { id: string; role?: string }, @Res() res: Response) {
    return sendMarketFile(res, await this.files.open(filename, user));
  }

  // A team member naming its business (X-Business-Id) uploads and opens offer files as that business.
  @MemberAccess('requests.respond')
  @Post(':filename/link')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'A 5-minute plain download link (apps and browsers open it without the token)' })
  link(@Param('filename') filename: string, @CurrentUser() user: { id: string; role?: string }) {
    return this.files.link(filename, user);
  }
}

type OpenedFile = Awaited<ReturnType<MarketFilesService['open']>>;

function sendMarketFile(res: Response, { file, name, mime }: OpenedFile) {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  if (file.kind === 'redirect') return res.redirect(302, file.url);
  res.setHeader('Content-Type', mime);
  res.setHeader('Content-Disposition', contentDisposition(name, mime.startsWith('image/')));
  res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
  return res.sendFile(file.path);
}

/** Signed short-lived links (issued by POST /market/files/:filename/link to an authorised user). */
@ApiTags('open-market')
@Controller('market/files/dl')
@Public()
export class MarketFileLinksController {
  constructor(private readonly files: MarketFilesService) {}

  @Get(':exp/:sig/:filename')
  @ApiOperation({ summary: 'Open a market file from a signed link' })
  async open(@Param('exp') exp: string, @Param('sig') sig: string, @Param('filename') filename: string, @Res() res: Response) {
    return sendMarketFile(res, await this.files.openSigned(filename, exp, sig));
  }
}

/** Customers (technicians, installers, anyone): post requests, compare offers, contact, rate. */
@ApiTags('open-market')
@Controller('market')
@UseInterceptors(SignMarketMediaInterceptor)
@SkipThrottle()
@UseGuards(JwtAuthGuard, RolesGuard, UserThrottleGuard)
@UserThrottle(MARKET_READ_THROTTLE)
@Roles('CUSTOMER', 'TRADER', 'CABIN_MANUFACTURER')
@ApiBearerAuth()
export class OpenMarketCustomerController {
  constructor(
    private readonly market: OpenMarketService,
    private readonly attribution: AttributionService,
    private readonly managed: ManagedMarketService,
  ) {}

  @PilotGate('market')
  @Post('requests')
  @UserThrottle(CREATE_THROTTLE)
  @ApiOperation({ summary: 'Post a part request; interested traders are notified' })
  async create(@CurrentUser('id') userId: string, @Body() dto: CreatePartRequestDto, @Req() req: Request) {
    const { attribution, ...rest } = dto;
    const res = await this.market.createRequest(userId, rest as CreatePartRequestDto);
    const id = (res as { id?: string })?.id;
    if (id) {
      // Best effort and off the response path: tracking never fails a request.
      void this.attribution
        .onRequestCreated({ userId, requestId: id, countryCode: dto.countryCode, source: dto.source }, attribution, {
          ip: (req.ip as string | undefined) ?? undefined,
          userAgent: String(req.headers?.['user-agent'] ?? '').slice(0, 300) || undefined,
        })
        .catch(() => undefined);
    }
    return res;
  }

  /** Quote cart: several products in one go (1..20); counts once against the daily cap. */
  @PilotGate('market')
  @Post('requests/batch')
  @UserThrottle(CREATE_THROTTLE)
  @ApiOperation({ summary: 'Post one quote request for several products (each becomes a request sharing a batchId)' })
  createBatch(@CurrentUser('id') userId: string, @Body() dto: CreatePartRequestBatchDto) {
    return this.market.createBatch(userId, dto);
  }

  @Get('requests/batches/:batchId')
  @ApiOperation({ summary: 'One of my quote-cart batches: its requests with offers count and status' })
  getBatch(@CurrentUser('id') userId: string, @Param('batchId', ParseUUIDPipe) batchId: string) {
    return this.market.getMyBatch(userId, batchId);
  }

  @Get('requests')
  @ApiOperation({ summary: 'My part requests, newest first, with the best price so far' })
  list(@CurrentUser('id') userId: string, @Query() q: ListQueryDto) {
    return this.market.listMyRequests(userId, q);
  }

  @Get('requests/:id')
  @ApiOperation({ summary: 'One of my requests with its offers, cheapest first' })
  get(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.market.getMyRequest(userId, id);
  }

  @Patch('requests/:id')
  @UserThrottle(MARKET_WRITE_THROTTLE)
  @ApiOperation({ summary: 'Edit the details of my open request (only before the first offer)' })
  update(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdatePartRequestDto) {
    return this.market.updateRequest(userId, id, dto);
  }

  @Post('requests/:id/publish')
  @HttpCode(HttpStatus.OK)
  @UserThrottle(CREATE_THROTTLE)
  @ApiOperation({ summary: 'Publish a draft opened for me by a linked system (ERP): sends it to the traders' })
  publish(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.market.publishRequest(userId, id);
  }

  @Post('requests/:id/extend')
  @HttpCode(HttpStatus.OK)
  @UserThrottle(MARKET_WRITE_THROTTLE)
  @ApiOperation({ summary: 'Extend my request once (open, or expired in the last 7 days)' })
  extend(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.market.extendRequest(userId, id);
  }

  @Post('requests/:id/repost')
  @UserThrottle(CREATE_THROTTLE)
  @ApiOperation({ summary: 'Post an expired/closed request again as a new one' })
  repost(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.market.repostRequest(userId, id);
  }

  @Post('requests/:id/close')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'I found what I need: stop accepting offers' })
  close(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.market.closeRequest(userId, id, 'CLOSED');
  }

  @Post('requests/:id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel my request' })
  cancel(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.market.closeRequest(userId, id, 'CANCELLED');
  }

  @Post('offers/:offerId/contact')
  @HttpCode(HttpStatus.OK)
  @UserThrottle(REVEAL_THROTTLE)
  @ApiOperation({ summary: "The trader's phone and WhatsApp for an offer on my request" })
  contact(@CurrentUser('id') userId: string, @Param('offerId', ParseUUIDPipe) offerId: string) {
    return this.market.revealContact(userId, offerId);
  }

  @Post('offers/:offerId/order')
  @HttpCode(HttpStatus.OK)
  @UserThrottle(MARKET_WRITE_THROTTLE)
  @ApiOperation({ summary: '«اطلب عبر مونترا»: order a managed offer (market mode MANAGED); returns the order and its payment' })
  order(@CurrentUser('id') userId: string, @Param('offerId', ParseUUIDPipe) offerId: string) {
    return this.managed.order(userId, offerId);
  }

  @Get('requests/:id/managed-order')
  @ApiOperation({ summary: 'My Montra order on a managed request: amount, payment (wallet / receipt) and fulfilment' })
  managedOrder(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.managed.view(userId, id);
  }

  @Post('requests/:id/managed-order/cancel')
  @HttpCode(HttpStatus.OK)
  @UserThrottle(MARKET_WRITE_THROTTLE)
  @ApiOperation({ summary: 'Withdraw my Montra order while it is unpaid and not picked up' })
  cancelManagedOrder(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.managed.cancelMine(userId, id);
  }

  @Post('offers/:offerId/review')
  @UserThrottle(MARKET_WRITE_THROTTLE)
  @ApiOperation({ summary: 'Rate the trader of an offer I contacted' })
  rate(
    @CurrentUser('id') userId: string,
    @Param('offerId', ParseUUIDPipe) offerId: string,
    @Body() dto: RateOfferDto,
  ) {
    return this.market.rateOffer(userId, offerId, dto);
  }
}

/** Traders: choose categories, see requests sent to them, answer with offers. */
@ApiTags('open-market')
@Controller('trader/market')
@UseInterceptors(SignMarketMediaInterceptor)
@SkipThrottle()
@UseGuards(JwtAuthGuard, RolesGuard, UserThrottleGuard)
@UserThrottle(MARKET_READ_THROTTLE)
@Roles('TRADER', 'CABIN_MANUFACTURER')
@ApiBearerAuth()
export class OpenMarketTraderController {
  constructor(
    private readonly market: OpenMarketService,
    // Optional so specs that build the controller by hand keep working.
    @Optional() private readonly reports?: TraderReportService,
    @Optional() private readonly links?: TraderLinkService,
  ) {}

  @MemberAccess('requests.respond')
  @Header('Cache-Control', 'private, no-store')
  @Get('reply-link/:token')
  @ApiOperation({ summary: 'App link: which of MY requests does this reply-link token point at (the app opens its request screen)' })
  async replyLink(@CurrentUser('id') userId: string, @Param('token') token: string) {
    if (!this.links) throw new NotFoundException('Not available');
    return this.links.resolveForTrader(token, await this.market.traderIdFor(userId));
  }

  @MemberAccess('inbox.read')
  @Get('categories')
  @ApiOperation({ summary: 'Categories I receive requests for' })
  async categories(@CurrentUser('id') userId: string) {
    return this.market.getTraderCategories(await this.market.traderIdFor(userId));
  }

  @Put('categories')
  @ApiOperation({ summary: 'Replace the categories I receive requests for' })
  async setCategories(@CurrentUser('id') userId: string, @Body() dto: SetTraderCategoriesDto) {
    return this.market.setTraderCategories(await this.market.traderIdFor(userId), dto.categoryIds);
  }

  @MemberAccess('inbox.read')
  @Get('countries')
  @ApiOperation({ summary: 'My country and the countries I export to' })
  async countries(@CurrentUser('id') userId: string) {
    return this.market.getServedCountries(await this.market.traderIdFor(userId));
  }

  @Put('countries')
  @ApiOperation({ summary: 'Countries I export to (requests from them reach me too)' })
  async setCountries(@CurrentUser('id') userId: string, @Body() dto: SetServedCountriesDto) {
    return this.market.setServedCountries(await this.market.traderIdFor(userId), dto.countryCodes);
  }

  @MemberAccess('inbox.read')
  @Get('stats')
  @ApiOperation({
    summary:
      'My market numbers: requests received, offers sent, contacted, response rate, rating. With ?period=current|previous also `month`: the monthly performance report (received, seen, replied, chosen, median reply minutes, rank, missed requests).',
  })
  async stats(@CurrentUser('id') userId: string, @Query() q: TraderStatsQueryDto) {
    const traderId = await this.market.traderIdFor(userId);
    const stats = await this.market.traderStats(traderId);
    if (!q.period || !this.reports) return stats;
    return { ...stats, month: await this.reports.report(traderId, q.period === 'previous' ? -1 : 0) };
  }

  @Put('monthly-report')
  @ApiOperation({ summary: 'Turn the monthly performance summary message on or off (the report stays visible)' })
  async setMonthlyReport(@CurrentUser('id') userId: string, @Body() dto: MonthlyReportPrefDto) {
    if (!this.reports) throw new NotFoundException();
    return this.reports.setOptOut(await this.market.traderIdFor(userId), !dto.enabled);
  }

  @MemberAccess('requests.respond')
  @Get('requests')
  @ApiOperation({ summary: 'Requests sent to me (tab: new | offered | closed | history)' })
  async inbox(@CurrentUser('id') userId: string, @Query() q: TraderInboxQueryDto) {
    return this.market.traderInbox(await this.market.traderIdFor(userId), q);
  }

  @MemberAccess('requests.respond')
  @Get('requests/:id')
  @ApiOperation({ summary: 'One request (marks it seen)' })
  async get(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.market.traderGetRequest(await this.market.traderIdFor(userId), id);
  }

  @MemberAccess('requests.respond')
  @Put('requests/:id/offer')
  @UserThrottle(MARKET_WRITE_THROTTLE)
  @ApiOperation({ summary: 'Send or update my offer (one or more prices)' })
  async offer(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SubmitOfferDto) {
    return this.market.submitOffer(await this.market.traderIdFor(userId), id, dto);
  }

  @MemberAccess('requests.respond')
  @Delete('requests/:id/offer')
  @ApiOperation({ summary: 'Withdraw my offer' })
  async withdraw(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.market.withdrawOffer(await this.market.traderIdFor(userId), id);
  }

  @MemberAccess('requests.respond')
  @Post('requests/:id/decline')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Not available: hide it and stop reminders (optional reason OUT_OF_STOCK | NOT_MY_CATEGORY | PRICE_UNKNOWN | OTHER + note)' })
  async decline(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: DeclineRequestDto) {
    return this.market.declineRequest(await this.market.traderIdFor(userId), id, new Date(), dto ?? {});
  }

  @MemberAccess('requests.respond')
  @Post('offers/:offerId/deal')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '«هل تمت الصفقة؟» — the trader reports SOLD / NOT_SOLD (optional amount) on an offer a customer revealed, from 48 h after the reveal' })
  async reportDeal(@CurrentUser('id') userId: string, @Param('offerId', ParseUUIDPipe) offerId: string, @Body() dto: TraderDealReportDto) {
    return this.market.reportTraderDeal(await this.market.traderIdFor(userId), offerId, dto);
  }
}

/** Admin: watch the market, especially requests nobody answered. */
@ApiTags('admin')
@Controller('admin/part-requests')
@UseInterceptors(SignMarketMediaInterceptor)
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@ApiBearerAuth()
export class OpenMarketAdminController {
  constructor(private readonly market: OpenMarketService) {}

  @Get()
  @ApiOperation({ summary: 'Part requests (filter: status, noOffers, search)' })
  list(@Query() q: AdminPartRequestQueryDto) {
    return this.market.adminList(q);
  }

  @Get(':id')
  @ApiOperation({ summary: 'A part request with its offers, reveals and dispatches' })
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.market.adminGet(id);
  }
}

/** Push devices of the signed-in user (the mobile app registers on sign-in). */
@ApiTags('devices')
@Controller('devices')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class DevicesController {
  constructor(private readonly push: PushService) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Register this device for push notifications' })
  register(@CurrentUser('id') userId: string, @Body() dto: RegisterDeviceDto) {
    if (!isExpoPushToken(dto.token)) throw new BadRequestException('Not an Expo push token');
    return this.push.register(userId, dto.token, dto.platform);
  }

  @Delete(':token')
  @ApiOperation({ summary: 'Stop push notifications on this device (sign-out)' })
  unregister(@CurrentUser('id') userId: string, @Param('token') token: string) {
    return this.push.unregister(userId, token);
  }
}
