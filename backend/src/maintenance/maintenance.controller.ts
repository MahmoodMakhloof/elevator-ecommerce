import { Body, Controller, Get, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ServiceReceiptDto } from '../service-requests/dto/service-request.dto';
import { MaintenanceService } from './maintenance.service';

/** The customer's own maintenance contracts. Anyone else's id is a 404. */
@ApiTags('Maintenance contracts')
@ApiBearerAuth()
@Controller('maintenance')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('CUSTOMER')
export class MaintenanceController {
  constructor(private readonly service: MaintenanceService) {}

  @Get()
  list(@CurrentUser() user: any) {
    return this.service.listMine(user.id);
  }

  @Get(':id')
  get(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getMine(user.id, id);
  }

  @Post(':id/invoices/:invoiceId/receipt')
  receipt(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('invoiceId', ParseUUIDPipe) invoiceId: string,
    @Body() dto: ServiceReceiptDto,
  ) {
    return this.service.submitInvoiceReceipt(user.id, id, invoiceId, dto);
  }

  @Post(':id/renewal-request')
  renew(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.requestRenewal(user.id, id);
  }
}
