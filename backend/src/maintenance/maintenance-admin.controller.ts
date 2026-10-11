import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ReasonDto } from '../service-requests/dto/service-request.dto';
import { MaintenanceAdminService } from './maintenance-admin.service';
import { AddVisitDto, AdminMaintenanceListQueryDto, CompleteVisitDto, UpdateVisitDto } from './dto/maintenance.dto';

@ApiTags('Maintenance contracts (admin)')
@ApiBearerAuth()
@Controller('admin/maintenance')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class MaintenanceAdminController {
  constructor(private readonly admin: MaintenanceAdminService) {}

  @Get()
  list(@Query() q: AdminMaintenanceListQueryDto) {
    return this.admin.list(q);
  }

  // Declared before ':id' so it isn't swallowed by the UUID route.
  @Get('action-count')
  async actionCount() {
    return { count: await this.admin.actionCount() };
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.getOne(id);
  }

  @Patch(':id/invoices/:invoiceId/confirm')
  confirmInvoice(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('invoiceId', ParseUUIDPipe) invoiceId: string,
  ) {
    return this.admin.confirmInvoice(id, invoiceId, user.id);
  }

  @Patch(':id/invoices/:invoiceId/reject')
  rejectInvoice(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('invoiceId', ParseUUIDPipe) invoiceId: string,
    @Body() dto: ReasonDto,
  ) {
    return this.admin.rejectInvoice(id, invoiceId, dto.reason);
  }

  @Post(':id/visits')
  addVisit(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AddVisitDto) {
    return this.admin.addVisit(id, dto);
  }

  @Patch(':id/visits/:visitId')
  updateVisit(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('visitId', ParseUUIDPipe) visitId: string,
    @Body() dto: UpdateVisitDto,
  ) {
    return this.admin.updateVisit(id, visitId, dto);
  }

  @Patch(':id/visits/:visitId/complete')
  completeVisit(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('visitId', ParseUUIDPipe) visitId: string,
    @Body() dto: CompleteVisitDto,
  ) {
    return this.admin.completeVisit(id, visitId, dto);
  }

  @Patch(':id/visits/:visitId/missed')
  missVisit(@Param('id', ParseUUIDPipe) id: string, @Param('visitId', ParseUUIDPipe) visitId: string) {
    return this.admin.markVisitMissed(id, visitId);
  }

  @Patch(':id/pause')
  pause(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.pause(id);
  }

  @Patch(':id/resume')
  resume(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.resume(id);
  }

  @Patch(':id/cancel')
  cancel(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReasonDto) {
    return this.admin.cancel(id, dto.reason, user.id);
  }
}
