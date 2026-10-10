import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ServiceRequestsAdminService } from './service-requests-admin.service';
import { ServiceCoverageService } from './service-coverage.service';
import { AdminListQueryDto, ReasonDto, RecordReportDto, ScheduleVisitDto, UpsertQuoteDto } from './dto/service-request.dto';
import { SetOrdersEnabledDto, UpsertCoverageDto } from './dto/service-coverage.dto';

@ApiTags('Service requests (admin)')
@ApiBearerAuth()
@Controller('admin/service-requests')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class ServiceRequestsAdminController {
  constructor(
    private readonly admin: ServiceRequestsAdminService,
    private readonly coverage: ServiceCoverageService,
  ) {}

  @Get()
  list(@Query() q: AdminListQueryDto) {
    return this.admin.list(q);
  }

  // Literal routes declared before ':id' so they aren't swallowed by the UUID route.
  @Get('action-count')
  async actionCount() {
    return { count: await this.admin.actionCount() };
  }

  @Get('coverage')
  listCoverage() {
    return this.coverage.listAdmin();
  }

  @Put('coverage')
  upsertCoverage(@Body() dto: UpsertCoverageDto) {
    return this.coverage.upsertAdmin(dto.entries);
  }

  @Patch('coverage/orders')
  setOrdersEnabled(@Body() dto: SetOrdersEnabledDto) {
    return this.coverage.setOrdersEnabled(dto.sectionId, dto.ordersEnabled);
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.getOne(id);
  }

  @Patch(':id/confirm-payment')
  confirmPayment(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.admin.confirmPayment(id, user.id);
  }

  @Patch(':id/reject-receipt')
  rejectReceipt(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ReasonDto) {
    return this.admin.rejectReceipt(id, dto.reason);
  }

  @Patch(':id/schedule')
  schedule(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ScheduleVisitDto) {
    return this.admin.schedule(id, dto);
  }

  @Patch(':id/report')
  report(@Param('id', ParseUUIDPipe) id: string, @Body() dto: RecordReportDto) {
    return this.admin.recordReport(id, dto);
  }

  @Put(':id/quote')
  quote(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpsertQuoteDto) {
    return this.admin.upsertQuote(id, dto);
  }

  @Patch(':id/confirm-deposit')
  confirmDeposit(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.admin.confirmDeposit(id, user.id);
  }

  @Patch(':id/reject-deposit')
  rejectDeposit(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ReasonDto) {
    return this.admin.rejectDeposit(id, dto.reason);
  }

  @Patch(':id/complete')
  complete(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.complete(id);
  }

  @Patch(':id/cancel')
  cancel(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReasonDto) {
    return this.admin.cancel(id, dto.reason, user.id);
  }
}
