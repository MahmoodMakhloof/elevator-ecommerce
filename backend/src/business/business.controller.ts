import { Body, Controller, NotFoundException, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { parsePageQuery } from '../common/pagination.util';
import { CommissionInvoiceService } from '../commissions/commission-invoice.service';
import { PrismaService } from '../prisma/prisma.service';
import { BusinessGuard, BusinessActionRequired, BusinessContext } from './business.guard';
import { BusinessTeamService } from './business-team.service';
import { MemberActionAuditService } from './member-action-audit';
import { BusinessInboxService, parseInboxFilters } from './business-inbox.service';
import { ChangeMemberRoleDto, InviteMemberDto } from './business.dto';
import { capabilitiesOf } from './business-permissions';
import { traderFilters } from '../home/home-summary';

const biz = (req: any): BusinessContext => req.business;

/**
 * The business account surface (docs/BUSINESS_ACCOUNT.md): who I am acting as,
 * the unified inbox and the team. Every handler declares the action it needs;
 * BusinessGuard resolves owner/member and checks the matrix (default-deny).
 */
@ApiTags('business')
@ApiBearerAuth()
@Controller('business')
@UseGuards(JwtAuthGuard, BusinessGuard)
export class BusinessController {
  constructor(
    private readonly team: BusinessTeamService,
    private readonly inbox: BusinessInboxService,
    private readonly commissionInvoices: CommissionInvoiceService,
    private readonly prisma: PrismaService,
    private readonly memberActions: MemberActionAuditService,
  ) {}

  @Get('me')
  @BusinessActionRequired('inbox.read')
  @ApiOperation({ summary: 'Which business I act for, my role and its capabilities' })
  async me(@Req() req: any) {
    const b = biz(req);
    const p = await this.prisma.traderProfile.findUnique({
      where: { id: b.businessId },
      select: { id: true, companyName: true, logo: true, isSupplier: true, isCabinManufacturer: true },
    });
    return { business: p, role: b.role, via: b.via, capabilities: capabilitiesOf(p ?? {}) };
  }

  // ---- unified inbox ----

  @Get('inbox')
  @BusinessActionRequired('inbox.read')
  @ApiOperation({ summary: 'One inbox: part orders, part requests, cabin orders, supply tenders (page, limit<=50, status, kind)' })
  async inboxList(@Req() req: any, @Query('page') page?: string, @Query('limit') limit?: string, @Query('status') status?: string, @Query('kind') kind?: string) {
    const b = biz(req);
    const pg = parsePageQuery(page ?? '1', limit ?? '20');
    const take = Math.min(pg.limit, 50);
    const f = parseInboxFilters(status, kind);
    return this.inbox.list(b.businessId, { supplier: b.isSupplier, cabinManufacturer: b.isCabinManufacturer }, { page: pg.page, limit: take, ...f });
  }

  @Get('inbox/counts')
  @BusinessActionRequired('inbox.read')
  @ApiOperation({ summary: 'Totals per status for the inbox tabs' })
  inboxCounts(@Req() req: any) {
    const b = biz(req);
    return this.inbox.counts(b.businessId, { supplier: b.isSupplier, cabinManufacturer: b.isCabinManufacturer });
  }

  @Get('home')
  @BusinessActionRequired('inbox.read')
  @ApiOperation({ summary: 'Trader/factory home: inbox chip counts (open work per filter) and per kind × status (docs/API_V2.md)' })
  async home(@Req() req: any) {
    const b = biz(req);
    const byKind = await this.inbox.countsByKind(b.businessId, { supplier: b.isSupplier, cabinManufacturer: b.isCabinManufacturer });
    return { filters: traderFilters(byKind), byKind };
  }

  // ---- money (read only here; paying is owner-only and lives on the trader endpoints) ----

  @Get('money/invoices')
  @BusinessActionRequired('money.read')
  @ApiOperation({ summary: 'Dues invoices (what is owed and when), no platform margin' })
  async moneyInvoices(@Req() req: any) {
    const b = biz(req);
    const invoices = await this.commissionInvoices.getTraderInvoices(b.businessId);
    return invoices.map((inv) => this.commissionInvoices.toTraderInvoiceSummary(inv));
  }

  // ---- team ----

  @Get('team')
  @BusinessActionRequired('team.read')
  @ApiOperation({ summary: 'Members of the business (owner first)' })
  teamList(@Req() req: any) {
    return this.team.list(biz(req).businessId);
  }

  @Get('team/activity')
  @BusinessActionRequired('team.manage')
  @ApiOperation({ summary: 'Owner only: what team members did through the owner endpoints, newest first (page, limit<=50)' })
  teamActivity(@Req() req: any, @Query('page') page?: string, @Query('limit') limit?: string) {
    const pg = parsePageQuery(page ?? '1', limit ?? '20');
    return this.memberActions.list(biz(req).businessId, pg.page, Math.min(pg.limit, 50));
  }

  @Post('team/invite')
  @HttpCode(HttpStatus.CREATED)
  @BusinessActionRequired('team.manage')
  @ApiOperation({ summary: 'Invite by mobile number (SALES | ACCOUNTS); binds on their first login if they have no account yet' })
  invite(@Req() req: any, @CurrentUser('id') userId: string, @Body() dto: InviteMemberDto) {
    return this.team.invite(biz(req).businessId, userId, dto.phone, dto.role);
  }

  @Patch('team/:memberId')
  @BusinessActionRequired('team.manage')
  @ApiOperation({ summary: 'Change a member role' })
  changeRole(@Req() req: any, @Param('memberId', ParseUUIDPipe) memberId: string, @Body() dto: ChangeMemberRoleDto) {
    return this.team.changeRole(biz(req).businessId, memberId, dto.role);
  }

  @Delete('team/:memberId')
  @BusinessActionRequired('team.manage')
  @ApiOperation({ summary: 'Remove a member (access ends on their next request)' })
  remove(@Req() req: any, @Param('memberId', ParseUUIDPipe) memberId: string) {
    return this.team.remove(biz(req).businessId, memberId);
  }
}

/** Admin: read-only view of a business's capabilities and team (the business detail page). */
@ApiTags('admin')
@ApiBearerAuth()
@Controller('admin/business')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class BusinessAdminController {
  constructor(
    private readonly team: BusinessTeamService,
    private readonly prisma: PrismaService,
  ) {}

  @Get(':id/team')
  @ApiOperation({ summary: 'Capabilities and members (including removed) of one business' })
  async teamOf(@Param('id', ParseUUIDPipe) id: string) {
    const business = await this.prisma.traderProfile.findUnique({
      where: { id },
      select: { id: true, companyName: true, isSupplier: true, isCabinManufacturer: true },
    });
    if (!business) throw new NotFoundException('Business not found');
    const members = await this.team.list(id, { includeRemoved: true });
    return { business, capabilities: capabilitiesOf(business), members };
  }
}

/** Invitations and memberships of the signed-in user: no business context yet, so no BusinessGuard. */
@ApiTags('business')
@ApiBearerAuth()
@Controller('business-invitations')
@UseGuards(JwtAuthGuard)
export class BusinessInvitationsController {
  constructor(private readonly team: BusinessTeamService) {}

  @Get()
  @ApiOperation({ summary: 'Invites addressed to me' })
  mine(@CurrentUser('id') userId: string) {
    return this.team.myInvitations(userId);
  }

  @Get('memberships')
  @ApiOperation({ summary: 'Businesses I belong to as a member' })
  memberships(@CurrentUser('id') userId: string) {
    return this.team.myBusinesses(userId);
  }

  /**
   * The businesses a delegated member may act for (same shape as `memberships`
   * in a business sign-in): ACTIVE SALES/ACCOUNTS rows in active businesses,
   * most recently joined first. Empty for plain customers. The portal and the
   * business app read it on reload to admit members and pick X-Business-Id.
   */
  @Get('access')
  @ApiOperation({ summary: 'Businesses I may act for as a team member (most recent first)' })
  async access(@CurrentUser('id') userId: string) {
    return { memberships: await this.team.myAccess(userId) };
  }

  @Post(':id/accept')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Accept an invite addressed to my verified phone' })
  accept(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.team.acceptInvitation(userId, id);
  }
}
