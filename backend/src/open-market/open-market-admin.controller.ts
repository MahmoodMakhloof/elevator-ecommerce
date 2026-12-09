import { Body, Controller, Get, HttpCode, HttpStatus, NotFoundException, Param, ParseUUIDPipe, Post, Query, UseGuards, UseInterceptors } from '@nestjs/common';
import { SignMarketMediaInterceptor } from './sign-media.interceptor';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { OpenMarketAdminService } from './open-market-admin.service';
import { OpenMarketKpisService } from './open-market-admin.kpis';
import { MarketDeclineReasonsService } from './market-decline-reasons';
import { TraderReportService } from './trader-report.service';
import { TraderStatsQueryDto } from './dto/trader-report.dto';
import {
  InviteCandidatesQueryDto,
  InviteTradersDto,
  MarketKpiQueryDto,
  ModerationReasonDto,
  MutedTradersQueryDto,
  MuteTraderDto,
  OptionalReasonDto,
} from './open-market-admin.dto';

/**
 * Admin operations on the open market: moderation, re-dispatch, invites, KPIs.
 * (Listing/reading requests stays on GET /admin/part-requests.)
 */
@ApiTags('admin')
@Controller('admin/market')
@UseInterceptors(SignMarketMediaInterceptor)
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@ApiBearerAuth()
export class OpenMarketOpsController {
  constructor(
    private readonly ops: OpenMarketAdminService,
    private readonly kpisService: OpenMarketKpisService,
    private readonly declineReasons: MarketDeclineReasonsService,
    private readonly traderReports: TraderReportService,
  ) {}

  @Get('traders/:id/report')
  @ApiOperation({ summary: "A trader's monthly performance report (?period=current|previous), as the trader sees it" })
  async traderReport(@Param('id', ParseUUIDPipe) id: string, @Query() q: TraderStatsQueryDto) {
    const report = await this.traderReports.report(id, q.period === 'previous' ? -1 : 0);
    if (!report) throw new NotFoundException('Trader not found');
    return report;
  }

  @Get('kpis')
  @ApiOperation({ summary: 'Market KPIs for a date range (from/to, YYYY-MM-DD) and an optional country' })
  kpis(@Query() q: MarketKpiQueryDto) {
    return this.kpisService.kpis(q);
  }

  @Get('decline-reasons')
  @ApiOperation({ summary: 'Why traders declined requests: counts per reason (by declinedAt, from/to YYYY-MM-DD, optional country) and the latest notes' })
  declineReasonCounts(@Query() q: MarketKpiQueryDto) {
    return this.declineReasons.breakdown(q);
  }

  // ── requests ──────────────────────────────────────────────────────────────

  @Post('requests/:id/hide')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Hide a request from traders (the customer sees "hidden by moderation")' })
  hideRequest(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ModerationReasonDto, @CurrentUser('id') adminId: string) {
    return this.ops.hideRequest(id, adminId, dto.reason);
  }

  @Post('requests/:id/unhide')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Show a hidden request again' })
  unhideRequest(@Param('id', ParseUUIDPipe) id: string) {
    return this.ops.unhideRequest(id);
  }

  @Post('requests/:id/close')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Close an open request (no more offers)' })
  closeRequest(@Param('id', ParseUUIDPipe) id: string, @Body() dto: OptionalReasonDto, @CurrentUser('id') adminId: string) {
    return this.ops.closeRequest(id, adminId, dto.reason);
  }

  @Post('requests/:id/redispatch')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Send the request to newly matching traders and remind those who never opened it' })
  redispatch(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') adminId: string) {
    return this.ops.redispatch(id, adminId);
  }

  @Get('requests/:id/invite-candidates')
  @ApiOperation({ summary: 'Search traders to invite (name/phone, country, category)' })
  inviteCandidates(@Param('id', ParseUUIDPipe) id: string, @Query() q: InviteCandidatesQueryDto) {
    return this.ops.inviteCandidates(id, q);
  }

  @Post('requests/:id/invite')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Send the request to hand-picked traders' })
  invite(@Param('id', ParseUUIDPipe) id: string, @Body() dto: InviteTradersDto, @CurrentUser('id') adminId: string) {
    return this.ops.invite(id, dto.traderIds, adminId);
  }

  // ── offers ────────────────────────────────────────────────────────────────

  @Post('offers/:id/hide')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Hide an offer from the customer (the trader sees "hidden by moderation")' })
  hideOffer(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ModerationReasonDto, @CurrentUser('id') adminId: string) {
    return this.ops.hideOffer(id, adminId, dto.reason);
  }

  @Post('offers/:id/unhide')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Show a hidden offer again' })
  unhideOffer(@Param('id', ParseUUIDPipe) id: string) {
    return this.ops.unhideOffer(id);
  }

  // ── traders ───────────────────────────────────────────────────────────────

  @Get('traders/muted')
  @ApiOperation({ summary: 'Traders muted from the market right now' })
  muted(@Query() q: MutedTradersQueryDto) {
    return this.ops.mutedTraders(q.countryCode);
  }

  @Post('traders/:id/mute')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Mute a trader: no new requests, no offers (optional end date)' })
  mute(@Param('id', ParseUUIDPipe) id: string, @Body() dto: MuteTraderDto, @CurrentUser('id') adminId: string) {
    return this.ops.muteTrader(id, adminId, dto.reason, dto.until);
  }

  @Post('traders/:id/unmute')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Let a muted trader back into the market' })
  unmute(@Param('id', ParseUUIDPipe) id: string) {
    return this.ops.unmuteTrader(id);
  }
}
