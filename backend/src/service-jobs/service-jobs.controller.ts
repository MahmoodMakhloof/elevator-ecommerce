import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { PilotGate } from '../ops/pilot.guard';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { UserThrottle, UserThrottleGuard } from '../common/throttle/user-throttle.guard';
import { revealThrottle } from '../common/throttle/reveal-throttle';
import { RateProviderDto } from '../providers/dto/providers.dto';
import { AcceptContractOfferDto, CancelServiceJobDto, CloseServiceJobDto, CreateServiceJobDto, JobListQueryDto } from './dto/service-jobs.dto';
import { ServiceContractsService } from './service-contracts.service';
import { AnswerDealDto } from './dto/contracts.dto';
import { ServiceJobsService } from './service-jobs.service';
import { ServiceDealsService } from './service-deals.service';
import { InstantJobsService } from './instant/instant-jobs.service';

const READ = { limit: 120, ttl: 60_000, name: 'jobs-read' };
const WRITE = { limit: 30, ttl: 60_000, name: 'jobs-write' };
/** «تواصل» hands out a phone number: its own hourly budget (common/throttle/reveal-throttle.ts). */
const REVEAL = revealThrottle('jobs-reveal');
const CREATE = { limit: 10, ttl: 3_600_000, name: 'jobs-create' };

/** Customers: «اطلب فني» — post a job, compare offers, contact, rate. */
@ApiTags('service-jobs')
@Controller('service-jobs')
@SkipThrottle()
@UseGuards(JwtAuthGuard, RolesGuard, UserThrottleGuard)
@UserThrottle(READ)
@Roles('CUSTOMER', 'TRADER', 'CABIN_MANUFACTURER')
@ApiBearerAuth()
export class ServiceJobsController {
  constructor(
    private readonly jobs: ServiceJobsService,
    private readonly deals: ServiceDealsService,
    private readonly contracts: ServiceContractsService,
    private readonly instant: InstantJobsService,
  ) {}

  @PilotGate('technicians')
  @Post()
  @UserThrottle(CREATE)
  @ApiOperation({ summary: 'Post a job; matching providers (service + coverage) are notified' })
  create(@CurrentUser('id') userId: string, @Body() dto: CreateServiceJobDto) {
    return this.jobs.createJob(userId, dto);
  }

  @Get()
  @ApiOperation({ summary: 'My jobs, newest first' })
  list(@CurrentUser('id') userId: string, @Query() q: JobListQueryDto) {
    return this.jobs.listMyJobs(userId, q);
  }

  @Get('deals/pending')
  @ApiOperation({ summary: '«اتفقت مع مين؟ بكام؟» questions waiting for my answer (jobs and profile contacts)' })
  pendingDeals(@CurrentUser('id') userId: string) {
    return this.deals.pending(userId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'One of my jobs with its offers (contact details masked until I reveal) and the deal question' })
  async get(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    const job = await this.jobs.getMyJob(userId, id);
    // INSTANT jobs carry the lifecycle block (technician card, report, payment); OFFERS jobs are unchanged.
    const instant = job.mode === 'INSTANT' ? await this.instant.customerView(userId, id) : undefined;
    return { ...job, deal: await this.deals.forJob(userId, id), ...(instant ? { instant } : {}) };
  }

  @Post(':id/deal')
  @HttpCode(HttpStatus.OK)
  @UserThrottle(WRITE)
  @ApiOperation({ summary: 'Answer «اتفقت مع مين؟ بكام؟»: HIRED {providerId?, price?} | HIRED_ELSEWHERE {price?} | NOT_YET | NO_DEAL' })
  answerDeal(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AnswerDealDto) {
    return this.deals.answerForJob(userId, id, dto);
  }

  @Post(':id/close')
  @HttpCode(HttpStatus.OK)
  @UserThrottle(WRITE)
  @ApiOperation({
    summary: 'I found a provider: stop accepting offers. Optional deal answer: { deal: { providerId | outside: true, price? } }',
  })
  async close(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CloseServiceJobDto) {
    const deal = dto?.deal ?? null;
    // Validate the answer before closing, so a bad provider id never leaves a closed job without its deal.
    if (deal && (deal.providerId || deal.outside)) await this.deals.recordAtClose(userId, id, deal, new Date(), { dryRun: true });
    const closed = await this.jobs.closeJob(userId, id, 'CLOSED');
    const recorded = deal ? await this.deals.recordAtClose(userId, id, deal) : null;
    return { ...closed, deal: recorded };
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  @UserThrottle(WRITE)
  @ApiOperation({ summary: 'Cancel my job (optional reason)' })
  cancel(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CancelServiceJobDto) {
    return this.jobs.closeJob(userId, id, 'CANCELLED', new Date(), { reason: dto?.reason });
  }

  @Post('offers/:offerId/accept-contract')
  @HttpCode(HttpStatus.OK)
  @UserThrottle(WRITE)
  @ApiOperation({
    summary: '«اقبل العقد»: accept a maintenance-contract offer; the contract is created ACTIVE from the offer terms (off-platform billing)',
  })
  acceptContract(@CurrentUser('id') userId: string, @Param('offerId', ParseUUIDPipe) offerId: string, @Body() dto: AcceptContractOfferDto) {
    return this.contracts.acceptOfferContract(userId, offerId, dto);
  }

  @Post('offers/:offerId/contact')
  @HttpCode(HttpStatus.OK)
  @UserThrottle(REVEAL)
  @ApiOperation({ summary: "The provider's phone and WhatsApp for an offer on my job (recorded)" })
  contact(@CurrentUser('id') userId: string, @Param('offerId', ParseUUIDPipe) offerId: string) {
    return this.jobs.revealOffer(userId, offerId);
  }

  @Post('offers/:offerId/review')
  @UserThrottle(WRITE)
  @ApiOperation({ summary: 'Rate the provider of an offer I contacted (24 h after the contact, once per job)' })
  rate(@CurrentUser('id') userId: string, @Param('offerId', ParseUUIDPipe) offerId: string, @Body() dto: RateProviderDto) {
    return this.jobs.rateOffer(userId, offerId, dto);
  }

  @Post('offers/:offerId/book')
  @HttpCode(HttpStatus.OK)
  @UserThrottle(WRITE)
  @ApiOperation({ summary: '«احجز عبر مونترا» is not part of the year-1 model: always 409 BOOKING_OFF (kept for old clients)' })
  book(@CurrentUser('id') userId: string, @Param('offerId', ParseUUIDPipe) offerId: string) {
    return this.jobs.bookOffer(userId, offerId);
  }
}
