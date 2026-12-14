import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { UserThrottle, UserThrottleGuard } from '../../common/throttle/user-throttle.guard';
import { RateProviderDto } from '../../providers/dto/providers.dto';
import { AcceptInstantDto, AdminInstantListQueryDto, AdminSettlementsQueryDto, CancelInstantDto, ConfirmInstantPaymentDto, DisputeInstantDto, EarningsQueryDto, InstantReportDto, PayInstantJobDto, RejectJobPaymentDto, ResolveInstantDisputeDto } from '../dto/instant-jobs.dto';
import { InstantJobsService } from './instant-jobs.service';

const READ = { limit: 240, ttl: 60_000, name: 'instant-read' };
const WRITE = { limit: 30, ttl: 60_000, name: 'instant-write' };

/** Customers: the INSTANT («فني فوري») lifecycle of my job. Reads come with GET /service-jobs/:id (`instant` block). */
@ApiTags('service-jobs')
@Controller('service-jobs')
@SkipThrottle()
@UseGuards(JwtAuthGuard, RolesGuard, UserThrottleGuard)
@UserThrottle(WRITE)
@Roles('CUSTOMER', 'TRADER', 'CABIN_MANUFACTURER')
@ApiBearerAuth()
export class ServiceJobsInstantController {
  constructor(private readonly instant: InstantJobsService) {}

  @Get(':id/instant')
  @UserThrottle(READ)
  @ApiOperation({ summary: 'My instant job: state, technician card, report, payment (poll every 5 s while not final)' })
  view(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.instant.customerView(userId, id);
  }

  @Post(':id/instant/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel before the technician arrives' })
  cancel(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CancelInstantDto) {
    return this.instant.customerCancel(userId, id, dto);
  }

  @Post(':id/instant/confirm-arrival')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '«تأكيد وصول الفني»' })
  confirmArrival(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.instant.confirmArrival(userId, id);
  }

  @Post(':id/instant/confirm-payment')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Confirm what I paid the technician directly (cash / transfer to him): {amountPaid, method}' })
  confirmPayment(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ConfirmInstantPaymentDto) {
    return this.instant.confirmPayment(userId, id, dto);
  }

  @Post(':id/instant/pay')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Pay Montra for a job paid through Montra: {method: WALLET | BANK_TRANSFER, proofImageUrl?}. WALLET pays at once; BANK_TRANSFER waits for Montra to confirm the receipt' })
  pay(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: PayInstantJobDto) {
    return this.instant.payToMontra(userId, id, dto);
  }

  @Post(':id/instant/reassign')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'The technician did not come: ask for another one (after the no-show window)' })
  reassign(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.instant.customerReassign(userId, id);
  }

  @Post(':id/instant/dispute')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Object to the report or the paid amount (while it is reported, or inside the dispute window after paying): an admin decides' })
  dispute(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: DisputeInstantDto) {
    return this.instant.customerDispute(userId, id, dto);
  }

  @Post(':id/instant/review')
  @ApiOperation({ summary: 'Rate the technician (24 h after he accepted, once)' })
  review(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RateProviderDto) {
    return this.instant.review(userId, id, dto);
  }
}

/** Technicians: instant offers, my active jobs, accept / decline / on the way / arrived / report. */
@ApiTags('provider')
@Controller('provider/instant')
@SkipThrottle()
@UseGuards(JwtAuthGuard, RolesGuard, UserThrottleGuard)
@UserThrottle(WRITE)
@Roles('CUSTOMER', 'TRADER', 'CABIN_MANUFACTURER')
@ApiBearerAuth()
export class ProviderInstantController {
  constructor(private readonly instant: InstantJobsService) {}

  @Get('pending')
  @UserThrottle(READ)
  @ApiOperation({ summary: 'Instant jobs offered to me right now (masked) with their countdown' })
  pending(@CurrentUser('id') userId: string) {
    return this.instant.pending(userId);
  }

  @Get('active')
  @UserThrottle(READ)
  @ApiOperation({ summary: 'My instant jobs in progress' })
  active(@CurrentUser('id') userId: string) {
    return this.instant.active(userId);
  }

  @Get(':jobId')
  @UserThrottle(READ)
  @ApiOperation({ summary: 'One instant job: masked while offered; customer name/phone/address after I accepted' })
  job(@CurrentUser('id') userId: string, @Param('jobId', ParseUUIDPipe) jobId: string) {
    return this.instant.providerJob(userId, jobId);
  }

  @Post(':jobId/accept')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'First to accept wins (409 JOB_TAKEN / OFFER_EXPIRED / PROVIDER_BUSY otherwise)' })
  accept(@CurrentUser('id') userId: string, @Param('jobId', ParseUUIDPipe) jobId: string, @Body() dto: AcceptInstantDto) {
    return this.instant.accept(userId, jobId, dto);
  }

  @Post(':jobId/decline')
  @HttpCode(HttpStatus.OK)
  decline(@CurrentUser('id') userId: string, @Param('jobId', ParseUUIDPipe) jobId: string) {
    return this.instant.decline(userId, jobId);
  }

  @Post(':jobId/en-route')
  @HttpCode(HttpStatus.OK)
  enRoute(@CurrentUser('id') userId: string, @Param('jobId', ParseUUIDPipe) jobId: string) {
    return this.instant.enRoute(userId, jobId);
  }

  @Post(':jobId/arrived')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '«وصلت»: notifies the customer, who confirms the arrival' })
  arrived(@CurrentUser('id') userId: string, @Param('jobId', ParseUUIDPipe) jobId: string) {
    return this.instant.claimArrival(userId, jobId);
  }

  @Post(':jobId/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Withdraw before arriving: the job goes to the next technician' })
  cancel(@CurrentUser('id') userId: string, @Param('jobId', ParseUUIDPipe) jobId: string, @Body() dto: CancelInstantDto) {
    return this.instant.providerCancel(userId, jobId, dto);
  }

  @Post(':jobId/dispute')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Object to the amount the customer paid (while reported, or inside the dispute window): an admin decides' })
  dispute(@CurrentUser('id') userId: string, @Param('jobId', ParseUUIDPipe) jobId: string, @Body() dto: DisputeInstantDto) {
    return this.instant.providerDispute(userId, jobId, dto);
  }

  @Put(':jobId/report')
  @ApiOperation({ summary: 'Visit report (findings, work, parts, labour, visit fee); sending again revises it until the customer pays' })
  report(@CurrentUser('id') userId: string, @Param('jobId', ParseUUIDPipe) jobId: string, @Body() dto: InstantReportDto) {
    return this.instant.report(userId, jobId, dto);
  }
}

/** Technicians: what I earned, what Montra took, and what I still owe. */
@ApiTags('provider')
@Controller('provider/earnings')
@SkipThrottle()
@UseGuards(JwtAuthGuard, RolesGuard, UserThrottleGuard)
@UserThrottle(READ)
@Roles('CUSTOMER', 'TRADER', 'CABIN_MANUFACTURER')
@ApiBearerAuth()
export class ProviderEarningsController {
  constructor(private readonly instant: InstantJobsService) {}

  @Get()
  @ApiOperation({ summary: 'Paid instant jobs in a period: gross, Montra commission, net, and my open commission dues' })
  earnings(@CurrentUser('id') userId: string, @Query() q: EarningsQueryDto) {
    return this.instant.earnings(userId, q);
  }
}

/** Admin: the live board of instant jobs, with cancel / reassign / force-arrival. */
@ApiTags('admin')
@Controller('admin/services/instant')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@ApiBearerAuth()
export class InstantJobsAdminController {
  constructor(private readonly instant: InstantJobsService) {}

  @Get('jobs')
  @Roles('ADMIN', 'FINANCE')
  @ApiOperation({ summary: 'Instant jobs (filter by state / country) with per-state counts' })
  list(@Query() q: AdminInstantListQueryDto) {
    return this.instant.adminList(q);
  }

  @Get('jobs/:id')
  @Roles('ADMIN', 'FINANCE')
  @ApiOperation({ summary: 'One instant job: timeline, waves offered, report and payment' })
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.instant.adminGet(id);
  }

  @Get('settlements')
  @Roles('ADMIN', 'FINANCE')
  @ApiOperation({ summary: 'Settled instant jobs (gross, commission, net) with KPIs for the period' })
  settlements(@Query() q: AdminSettlementsQueryDto) {
    return this.instant.adminSettlements(q);
  }

  @Get('payments')
  @Roles('ADMIN', 'FINANCE')
  @ApiOperation({ summary: 'Customer payments to Montra for instant jobs (default: receipts waiting for confirmation)' })
  payments(@Query() q: AdminInstantListQueryDto) {
    // `state` carries the charge status here (RECEIPT_SUBMITTED | CONFIRMED | PENDING | VOID).
    return this.instant.adminPayments({ status: q.state, page: q.page, limit: q.limit });
  }

  @Post('payments/:chargeId/confirm')
  @HttpCode(HttpStatus.OK)
  @Roles('ADMIN', 'FINANCE')
  @ApiOperation({ summary: 'Confirm the customer receipt: the job goes REPORTED → PAID (exactly once)' })
  confirmPayment(@CurrentUser('id') adminId: string, @Param('chargeId', ParseUUIDPipe) chargeId: string) {
    return this.instant.adminConfirmPayment(chargeId, adminId);
  }

  @Post('payments/:chargeId/reject')
  @HttpCode(HttpStatus.OK)
  @Roles('ADMIN', 'FINANCE')
  @ApiOperation({ summary: 'Reject the receipt with a reason: the customer can upload another or pay from the wallet' })
  rejectPayment(@CurrentUser('id') adminId: string, @Param('chargeId', ParseUUIDPipe) chargeId: string, @Body() dto: RejectJobPaymentDto) {
    return this.instant.adminRejectPayment(chargeId, adminId, dto.reason);
  }

  @Post('jobs/:id/resolve-dispute')
  @HttpCode(HttpStatus.OK)
  @Roles('ADMIN', 'FINANCE')
  @ApiOperation({ summary: 'Decide a dispute: CONFIRM | ADJUST {amount} | CANCEL | REFUND (through Montra), with a note (ADMIN or FINANCE)' })
  resolveDispute(@CurrentUser('id') adminId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ResolveInstantDisputeDto) {
    return this.instant.adminResolveDispute(id, adminId, dto);
  }

  @Post('jobs/:id/cancel')
  @HttpCode(HttpStatus.OK)
  cancel(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CancelInstantDto) {
    return this.instant.adminCancel(id, dto.reason ?? null);
  }

  @Post('jobs/:id/reassign')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Drop the technician (before arrival) and send the job out again' })
  reassign(@Param('id', ParseUUIDPipe) id: string) {
    return this.instant.adminReassign(id);
  }

  @Post('jobs/:id/force-arrival')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Confirm the arrival on the customer behalf (he does not answer)' })
  forceArrival(@Param('id', ParseUUIDPipe) id: string) {
    return this.instant.adminForceArrival(id);
  }
}
