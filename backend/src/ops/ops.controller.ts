import { Body, Controller, Get, Header, Param, ParseUUIDPipe, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { localeFromHeader } from '../i18n/i18n';
import { ApprovalsService } from './approvals.service';
import { DealRewardService } from './deal-reward.service';
import { JoinWaitlistDto, PilotScopeDto, QueueOwnerDto } from './dto/ops.dto';
import { PilotService } from './pilot.service';

/** Anonymous: pilot scope for the site and apps, the waitlist, and the deal-confirmation reward to promise. */
@ApiTags('public')
@Controller('public')
export class OpsPublicController {
  constructor(
    private readonly pilot: PilotService,
    private readonly dealReward: DealRewardService,
  ) {}

  @Public()
  @Get('pilot')
  @ApiOperation({ summary: 'Pilot scope: open sections and pilot regions (empty = everything open)' })
  scope() {
    return this.pilot.publicScope();
  }

  @Public()
  @Post('pilot/waitlist')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: 'Leave a phone number to hear when Montra reaches this area' })
  join(@Body() dto: JoinWaitlistDto, @Req() req: any) {
    const locale = req.user?.locale ?? localeFromHeader(req.headers?.['accept-language']);
    return this.pilot.joinWaitlist(dto, req.user?.id ?? null, locale);
  }

  @Public()
  @Get('deal-reward')
  @ApiOperation({ summary: 'Reward the «did you buy?» card may promise in a country ({amount:null} = none)' })
  dealRewardOffer(@Query('country') country?: string) {
    return this.dealReward.offer(country);
  }
}

@ApiTags('admin/ops')
@ApiBearerAuth()
@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class OpsAdminController {
  constructor(
    private readonly pilot: PilotService,
    private readonly dealReward: DealRewardService,
    private readonly approvals: ApprovalsService,
  ) {}

  @Get('pilot')
  pilotScope() {
    return this.pilot.adminScope();
  }

  @Put('pilot')
  setPilotScope(@CurrentUser('id') adminId: string, @Body() dto: PilotScopeDto) {
    return this.pilot.writeScope(dto, adminId);
  }

  @Get('pilot/waitlist')
  waitlist(@Query() q: { countryCode?: string; contacted?: string; page?: number; limit?: number }) {
    return this.pilot.waitlist(q);
  }

  @Get('pilot/waitlist/export')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="pilot-waitlist.csv"')
  async waitlistExport(@Query('countryCode') countryCode?: string) {
    return '﻿' + (await this.pilot.waitlistCsv(countryCode));
  }

  @Post('pilot/waitlist/:id/contacted')
  contacted(@Param('id', ParseUUIDPipe) id: string, @Body() body: { contacted?: boolean }) {
    return this.pilot.markContacted(id, body?.contacted !== false);
  }

  @Get('approvals')
  @ApiOperation({ summary: '«طابور الموافقات»: every manual queue with count, oldest age, deadline flag and owner' })
  approvalsOverview() {
    return this.approvals.overview();
  }

  @Put('approvals/:source/owner')
  setOwner(@Param('source') source: string, @Body() dto: QueueOwnerDto) {
    return this.approvals.setOwner(source, dto.adminId ?? null);
  }

  @Get('deal-rewards')
  dealRewards(@Query() q: { status?: string; disputed?: string; page?: number; limit?: number }) {
    return this.dealReward.adminList(q);
  }

  @Post('deal-rewards/:id/approve')
  approveReward(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') adminId: string) {
    return this.dealReward.approve(id, adminId);
  }

  @Post('deal-rewards/:id/reject')
  rejectReward(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') adminId: string) {
    return this.dealReward.reject(id, adminId);
  }

  @Post('deal-rewards/:id/resolve-dispute')
  resolveDispute(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') adminId: string) {
    return this.dealReward.resolveDispute(id, adminId);
  }
}
