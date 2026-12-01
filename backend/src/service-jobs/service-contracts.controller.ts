import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseIntPipe, ParseUUIDPipe, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { UserThrottle, UserThrottleGuard } from '../common/throttle/user-throttle.guard';
import {
  AdminContractsQueryDto,
  ContractListQueryDto,
  ContractOptionalReasonDto,
  ContractReasonDto,
  DisputeVisitDto,
  LinkPartRequestDto,
  LogVisitDto,
  ProposeContractDto,
  RenewContractDto,
} from './dto/contracts.dto';
import { ServiceContractsService } from './service-contracts.service';

const READ = { limit: 120, ttl: 60_000, name: 'contracts-read' };
const WRITE = { limit: 30, ttl: 60_000, name: 'contracts-write' };

/** Customers: «عقودي» — maintenance contracts offered to me. */
@ApiTags('service-contracts')
@Controller('service-contracts')
@SkipThrottle()
@UseGuards(JwtAuthGuard, RolesGuard, UserThrottleGuard)
@UserThrottle(READ)
@Roles('CUSTOMER', 'TRADER', 'CABIN_MANUFACTURER')
@ApiBearerAuth()
export class ServiceContractsCustomerController {
  constructor(private readonly contracts: ServiceContractsService) {}

  @Get()
  @ApiOperation({ summary: 'My maintenance contracts (offers, active, past), newest first' })
  list(@CurrentUser('id') userId: string, @Query() q: ContractListQueryDto) {
    return this.contracts.customerList(userId, q);
  }

  @Get(':id')
  @ApiOperation({ summary: 'One contract with its visit schedule, logs and part-request drafts' })
  get(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.contracts.customerGet(userId, id);
  }

  @Post(':id/accept')
  @HttpCode(HttpStatus.OK)
  @UserThrottle(WRITE)
  @ApiOperation({ summary: 'Accept the offer: the contract starts and the visit schedule is generated' })
  accept(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.contracts.accept(userId, id);
  }

  @Post(':id/decline')
  @HttpCode(HttpStatus.OK)
  @UserThrottle(WRITE)
  decline(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ContractOptionalReasonDto) {
    return this.contracts.decline(userId, id, dto.reason);
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  @UserThrottle(WRITE)
  @ApiOperation({ summary: 'End an active contract (reason required); future visits are cancelled' })
  cancel(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ContractReasonDto) {
    return this.contracts.cancel(userId, id, dto.reason, 'CUSTOMER');
  }

  @Post(':id/visits/:visitId/confirm')
  @HttpCode(HttpStatus.OK)
  @UserThrottle(WRITE)
  confirm(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Param('visitId', ParseUUIDPipe) visitId: string) {
    return this.contracts.confirmVisit(userId, id, visitId);
  }

  @Post(':id/visits/:visitId/dispute')
  @HttpCode(HttpStatus.OK)
  @UserThrottle(WRITE)
  dispute(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Param('visitId', ParseUUIDPipe) visitId: string, @Body() dto: DisputeVisitDto) {
    return this.contracts.disputeVisit(userId, id, visitId, dto.note);
  }

  @Post(':id/visits/:visitId/issues/:index/part-request')
  @HttpCode(HttpStatus.OK)
  @UserThrottle(WRITE)
  @ApiOperation({ summary: 'Link the part request I posted (POST /market/requests) from an issue draft' })
  linkPart(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('visitId', ParseUUIDPipe) visitId: string,
    @Param('index', ParseIntPipe) index: number,
    @Body() dto: LinkPartRequestDto,
  ) {
    return this.contracts.linkPartRequest(userId, id, visitId, index, dto.partRequestId);
  }
}

/** Providers: «عقود الصيانة» (business app «خدمات», web /provider/contracts). */
@ApiTags('provider')
@Controller('provider/contracts')
@SkipThrottle()
@UseGuards(JwtAuthGuard, RolesGuard, UserThrottleGuard)
@UserThrottle(READ)
@Roles('CUSTOMER', 'TRADER', 'CABIN_MANUFACTURER')
@ApiBearerAuth()
export class ProviderContractsController {
  constructor(private readonly contracts: ServiceContractsService) {}

  @Get()
  list(@CurrentUser('id') userId: string, @Query() q: ContractListQueryDto) {
    return this.contracts.providerList(userId, q);
  }

  @Get('candidates')
  @ApiOperation({ summary: 'Customers who contacted me (jobs, profile) that I can offer a contract to' })
  candidates(@CurrentUser('id') userId: string) {
    return this.contracts.candidates(userId);
  }

  @Post()
  @UserThrottle(WRITE)
  @ApiOperation({ summary: 'Propose a maintenance contract (jobId | revealId | customerPhone)' })
  propose(@CurrentUser('id') userId: string, @Body() dto: ProposeContractDto) {
    return this.contracts.propose(userId, dto);
  }

  @Get(':id')
  get(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.contracts.providerGet(userId, id);
  }

  @Post(':id/withdraw')
  @HttpCode(HttpStatus.OK)
  @UserThrottle(WRITE)
  withdraw(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.contracts.withdraw(userId, id);
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  @UserThrottle(WRITE)
  cancel(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ContractReasonDto) {
    return this.contracts.cancel(userId, id, dto.reason, 'PROVIDER');
  }

  @Post(':id/renew')
  @UserThrottle(WRITE)
  @ApiOperation({ summary: 'Propose a renewal starting when this contract ends' })
  renew(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RenewContractDto) {
    return this.contracts.renew(userId, id, dto);
  }

  @Put(':id/visits/:visitId')
  @UserThrottle(WRITE)
  @ApiOperation({ summary: 'Log a visit: date, notes, photos, issues found (an issue needing a part gives the customer a part-request draft)' })
  log(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Param('visitId', ParseUUIDPipe) visitId: string, @Body() dto: LogVisitDto) {
    return this.contracts.logVisit(userId, id, visitId, dto);
  }
}

/** Admin: contracts list/detail, cancel. KPIs ride on GET /admin/services/kpis. */
@ApiTags('admin')
@Controller('admin/services/contracts')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@ApiBearerAuth()
export class ServiceContractsAdminController {
  constructor(private readonly contracts: ServiceContractsService) {}

  @Get()
  list(@Query() q: AdminContractsQueryDto) {
    return this.contracts.adminList(q);
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.contracts.adminGet(id);
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  cancel(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ContractReasonDto, @CurrentUser('id') adminId: string) {
    return this.contracts.cancel(adminId, id, dto.reason, 'ADMIN');
  }
}
