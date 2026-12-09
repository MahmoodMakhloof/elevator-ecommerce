import { MemberAccess } from '../business/member-access';
import { PilotGate } from '../ops/pilot.guard';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import type { Response } from 'express';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { Public } from '../common/decorators/public.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { UserThrottle, UserThrottleGuard } from '../common/throttle/user-throttle.guard';
import { TendersService } from './tenders.service';
import { TendersAdminService } from './tenders-admin.service';
import { TenderFilesService } from './tender-files.service';
import { TenderPaymentsService } from './tender-payments.service';
import { TENDER_FILE_MAX_BYTES, TENDER_FILE_NAME } from './tender-policy';
import {
  AdminCancelDto,
  AdminListQueryDto,
  AdminPaymentsQueryDto,
  AwardDto,
  BrowseQueryDto,
  CreateTenderDto,
  FeesQueryDto,
  MarkRefundedDto,
  PageQueryDto,
  PayDto,
  ReasonDto,
  ReceiptDto,
  RequiredReasonDto,
  ProgressDto,
  ReviewDto,
  SubmitBidDto,
  UpdateTenderDto,
} from './dto/tenders.dto';

const READ = { limit: 120, ttl: 60_000, name: 'tender-read' };
const WRITE = { limit: 30, ttl: 60_000, name: 'tender-write' };
const UPLOAD = { limit: 40, ttl: 3_600_000, name: 'tender-upload' };

type Me = { id: string; role: string };

/** Customers: create, pay, follow, close, cancel, award, rate. Static routes come before `:id`. */
@ApiTags('tenders')
@Controller('tenders')
@SkipThrottle()
@UseGuards(JwtAuthGuard, RolesGuard, UserThrottleGuard)
@UserThrottle(READ)
@Roles('CUSTOMER', 'TRADER', 'CABIN_MANUFACTURER')
@ApiBearerAuth()
export class TendersCustomerController {
  constructor(
    private readonly tenders: TendersService,
    private readonly payments: TenderPaymentsService,
  ) {}

  @PilotGate('tenders')
  @Post()
  @UserThrottle(WRITE)
  @ApiOperation({ summary: 'Create a DRAFT tender (B↔C contract); pay the creation fee to publish it' })
  create(@CurrentUser('id') userId: string, @Body() dto: CreateTenderDto) {
    return this.tenders.createDraft(userId, dto);
  }

  @Get('mine')
  mine(@CurrentUser('id') userId: string, @Query() q: PageQueryDto) {
    return this.tenders.listMine(userId, q.page, q.pageSize);
  }

  @Get('fees')
  @ApiOperation({ summary: 'Creation and entry fees in a country (its currency)' })
  fees(@Query() q: FeesQueryDto) {
    return this.tenders.fees(q.countryCode);
  }

  @Post('payments/:paymentId/receipt')
  @HttpCode(HttpStatus.OK)
  @UserThrottle(WRITE)
  @ApiOperation({ summary: 'Attach a bank-transfer receipt (from POST /upload/receipt) to a creation or entry fee' })
  async receipt(@CurrentUser('id') userId: string, @Param('paymentId', ParseUUIDPipe) paymentId: string, @Body() dto: ReceiptDto) {
    return TenderPaymentsService.view(await this.payments.submitReceipt(userId, paymentId, dto.proofImageUrl));
  }

  @Post('payments/:paymentId/cancel')
  @HttpCode(HttpStatus.OK)
  @UserThrottle(WRITE)
  cancelPayment(@CurrentUser('id') userId: string, @Param('paymentId', ParseUUIDPipe) paymentId: string) {
    return this.tenders.cancelMyPayment(userId, paymentId);
  }

  @Get(':id')
  detail(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.tenders.ownerDetail(userId, id);
  }

  @Patch(':id')
  @UserThrottle(WRITE)
  update(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateTenderDto) {
    return this.tenders.update(userId, id, dto);
  }

  @Post(':id/pay')
  @HttpCode(HttpStatus.OK)
  @UserThrottle(WRITE)
  @ApiOperation({ summary: 'Pay the creation fee: WALLET publishes now; BANK_TRANSFER returns a pending payment + bank details' })
  pay(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: PayDto) {
    return this.tenders.payCreation(userId, id, dto.method);
  }

  @Post(':id/close')
  @HttpCode(HttpStatus.OK)
  @UserThrottle(WRITE)
  @ApiOperation({ summary: 'Close early (needs ≥1 bid): bids are revealed now' })
  close(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.tenders.closeEarly(userId, id);
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  @UserThrottle(WRITE)
  cancel(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReasonDto) {
    return this.tenders.cancelByCustomer(userId, id, dto.reason);
  }

  @Post(':id/award')
  @HttpCode(HttpStatus.OK)
  @UserThrottle(WRITE)
  award(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AwardDto) {
    return this.tenders.award(userId, id, dto.bidId);
  }

  @Post(':id/review')
  @HttpCode(HttpStatus.OK)
  @UserThrottle(WRITE)
  review(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReviewDto) {
    return this.tenders.review(userId, id, dto.rating, dto.comment);
  }

  @Post(':id/progress')
  @HttpCode(HttpStatus.OK)
  @UserThrottle(WRITE)
  @ApiOperation({ summary: '«المشروع ماشي؟» after the award: ON_TRACK | DELAYED | STOPPED' })
  progress(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ProgressDto) {
    return this.tenders.ownerProgress(userId, id, dto.status);
  }
}

/** Companies (and traders for SUPPLY): browse teasers, join (entry fee), bid. */
@ApiTags('tenders')
@Controller('bidder/tenders')
@SkipThrottle()
@UseGuards(JwtAuthGuard, RolesGuard, UserThrottleGuard)
@UserThrottle(READ)
@Roles('CUSTOMER', 'TRADER', 'CABIN_MANUFACTURER')
@ApiBearerAuth()
export class TendersBidderController {
  // Team members (X-Business-Id): SALES browses and bids for a business that joined;
  // joining pays the entry fee from the business, so it stays owner-only (money).
  constructor(private readonly tenders: TendersService) {}

  @MemberAccess('inbox.read')
  @Get('eligibility')
  eligibility(@CurrentUser('id') userId: string) {
    return this.tenders.eligibility(userId);
  }

  @MemberAccess('inbox.read')
  @Get()
  @ApiOperation({ summary: 'Open tenders (teasers only) for eligible bidders' })
  browse(@CurrentUser('id') userId: string, @Query() q: BrowseQueryDto) {
    return this.tenders.browse(userId, q);
  }

  @MemberAccess('inbox.read')
  @Get('mine')
  mine(@CurrentUser('id') userId: string) {
    return this.tenders.myParticipations(userId);
  }

  @MemberAccess('inbox.read')
  @Get(':id')
  @ApiOperation({ summary: 'Teaser before joining; full file + my sealed bid after' })
  detail(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.tenders.bidderDetail(userId, id);
  }

  @Post(':id/join')
  @HttpCode(HttpStatus.OK)
  @UserThrottle(WRITE)
  join(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: PayDto) {
    return this.tenders.join(userId, id, dto.method);
  }

  @MemberAccess('requests.respond')
  @Put(':id/bid')
  @UserThrottle(WRITE)
  @ApiOperation({ summary: 'Place or edit my sealed bid (until the deadline)' })
  bid(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SubmitBidDto) {
    return this.tenders.submitBid(userId, id, dto);
  }

  @MemberAccess('requests.respond')
  @Post(':id/bid/withdraw')
  @HttpCode(HttpStatus.OK)
  @UserThrottle(WRITE)
  withdraw(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.tenders.withdrawBid(userId, id);
  }

  @MemberAccess('requests.respond')
  @Post(':id/progress')
  @HttpCode(HttpStatus.OK)
  @UserThrottle(WRITE)
  @ApiOperation({ summary: 'Winner: «المشروع ماشي؟» ON_TRACK | DELAYED | STOPPED' })
  progress(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ProgressDto) {
    return this.tenders.bidderProgress(userId, id, dto.status);
  }

  @MemberAccess('requests.respond')
  @Post(':id/rate-customer')
  @HttpCode(HttpStatus.OK)
  @UserThrottle(WRITE)
  @ApiOperation({ summary: 'Winner rates the customer (24 h after the award, once): shown to companies as customer reliability' })
  rateCustomer(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReviewDto) {
    return this.tenders.rateCustomer(userId, id, dto.rating, dto.comment);
  }
}

/** Private tender/bid files. Upload and link need a session; the link itself is signed and short-lived. */
@ApiTags('tenders')
@Controller('tender-files')
export class TenderFilesController {
  constructor(private readonly files: TenderFilesService) {}

  @Post()
  @UseGuards(JwtAuthGuard, UserThrottleGuard)
  @SkipThrottle()
  @UserThrottle(UPLOAD)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: TENDER_FILE_MAX_BYTES, files: 1 } }))
  @ApiConsumes('multipart/form-data')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Upload a tender/bid attachment (PDF, Excel, Word, DWG/DXF, ZIP, images; 15 MB)' })
  upload(@UploadedFile() file: Express.Multer.File, @CurrentUser() user: Me) {
    return this.files.upload(user, file);
  }

  @Post(':filename/link')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'A 5-minute download link, if you may read the file' })
  link(@Param('filename') filename: string, @CurrentUser() user: Me) {
    if (!TENDER_FILE_NAME.test(filename)) throw new NotFoundException('File not found');
    return this.files.link(user, filename);
  }

  @Get('dl/:filename')
  // The signature is the credential: apps and browsers open this without a bearer header (global JwtAuthGuard).
  @Public()
  @ApiOperation({ summary: 'Download through a signed link' })
  async download(
    @Param('filename') filename: string,
    @Query() q: { u?: string; exp?: string; sig?: string },
    @Res() res: Response,
  ) {
    if (!TENDER_FILE_NAME.test(filename)) throw new NotFoundException('File not found');
    const { key, file, private: pf } = await this.files.resolveDownload(filename, q);
    res.setHeader('Cache-Control', 'no-store');
    if (pf.kind === 'redirect') return res.redirect(302, pf.url);
    if (!(await this.files.existsPrivate(key))) throw new NotFoundException('File not found');
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(file.originalName)}`);
    res.sendFile(pf.path);
  }
}

/** Admin: moderation, fee receipts, KPIs. */
@ApiTags('admin')
@Controller('admin/tenders')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN', 'FINANCE')
@ApiBearerAuth()
export class TendersAdminController {
  constructor(private readonly admin: TendersAdminService) {}

  @Get()
  list(@Query() q: AdminListQueryDto) {
    return this.admin.list(q);
  }

  @Get('kpis')
  kpis(@Query('countryCode') countryCode?: string, @Query('days') days?: string) {
    const d = parseInt(days ?? '', 10);
    return this.admin.kpis({ countryCode: countryCode?.toUpperCase() || undefined, days: Number.isFinite(d) && d > 0 && d <= 365 ? d : 30 });
  }

  @Get('payments')
  payments(@Query() q: AdminPaymentsQueryDto) {
    return this.admin.payments(q);
  }

  @Post('payments/:paymentId/confirm')
  @HttpCode(HttpStatus.OK)
  confirm(@Param('paymentId', ParseUUIDPipe) id: string, @CurrentUser('id') adminId: string) {
    return this.admin.confirm(id, adminId);
  }

  @Post('payments/:paymentId/reject')
  @HttpCode(HttpStatus.OK)
  reject(@Param('paymentId', ParseUUIDPipe) id: string, @Body() dto: RequiredReasonDto, @CurrentUser('id') adminId: string) {
    return this.admin.reject(id, adminId, dto.reason);
  }

  @Post('payments/:paymentId/mark-refunded')
  @HttpCode(HttpStatus.OK)
  markRefunded(@Param('paymentId', ParseUUIDPipe) id: string, @Body() dto: MarkRefundedDto, @CurrentUser('id') adminId: string) {
    return this.admin.markRefunded(id, adminId, dto.reference);
  }

  @Get(':id')
  detail(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.detail(id);
  }

  @Post(':id/hide')
  @HttpCode(HttpStatus.OK)
  @Roles('ADMIN')
  hide(@Param('id', ParseUUIDPipe) id: string, @Body() dto: RequiredReasonDto, @CurrentUser('id') adminId: string) {
    return this.admin.hide(id, adminId, dto.reason);
  }

  @Post(':id/unhide')
  @HttpCode(HttpStatus.OK)
  @Roles('ADMIN')
  unhide(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.unhide(id);
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  @Roles('ADMIN')
  cancel(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AdminCancelDto, @CurrentUser('id') adminId: string) {
    return this.admin.cancel(id, adminId, dto.reason, dto.refundCreationFee);
  }
}
