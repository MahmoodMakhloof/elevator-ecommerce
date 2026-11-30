import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { MarketReportsService } from './reports.service';
import { AdminReportsQueryDto, CreateMarketReportDto, ResolveReportDto } from './dto/market-report.dto';

/** Customers report offers/traders; traders report requests/customers. */
@ApiTags('open-market')
@Controller('market/reports')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('CUSTOMER', 'TRADER', 'CABIN_MANUFACTURER')
@ApiBearerAuth()
export class MarketReportsController {
  constructor(private readonly reports: MarketReportsService) {}

  @Post()
  @Throttle({ default: { limit: 10, ttl: 3_600_000 } })
  @ApiOperation({ summary: 'Report an offer or trader (customer) / a request or customer (trader)' })
  create(@CurrentUser('id') userId: string, @Body() dto: CreateMarketReportDto) {
    return this.reports.create(userId, dto);
  }
}

/** Admin queue of market reports with resolve actions. */
@ApiTags('admin')
@Controller('admin/market/reports')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@ApiBearerAuth()
export class AdminMarketReportsController {
  constructor(private readonly reports: MarketReportsService) {}

  @Get()
  @ApiOperation({ summary: 'Reports (filter: status, targetType, countryCode)' })
  list(@Query() q: AdminReportsQueryDto) {
    return this.reports.adminList(q);
  }

  @Post(':id/resolve')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Resolve: DISMISS | NONE | HIDE_CONTENT | MUTE_TRADER | HIDE_REVIEW' })
  resolve(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ResolveReportDto, @CurrentUser('id') adminId: string) {
    return this.reports.resolve(id, adminId, dto);
  }
}
