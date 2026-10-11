import { Body, Controller, Get, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ServiceRequestsService } from './service-requests.service';
import { AcceptQuoteDto, CreateServiceRequestDto, DeclineQuoteDto, ServiceReceiptDto } from './dto/service-request.dto';

@ApiTags('Service requests')
@ApiBearerAuth()
@Controller('service-requests')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('CUSTOMER')
export class ServiceRequestsController {
  constructor(private readonly service: ServiceRequestsService) {}

  @Post()
  create(@CurrentUser() user: any, @Body() dto: CreateServiceRequestDto) {
    return this.service.create(user.id, dto);
  }

  @Get()
  list(@CurrentUser() user: any) {
    return this.service.listMine(user.id);
  }

  // Declared before ':id' so it isn't swallowed by the UUID route.
  @Get('payment-details')
  paymentDetails() {
    return this.service.getPaymentDetails();
  }

  @Get(':id')
  get(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getMine(user.id, id);
  }

  @Post(':id/receipt')
  receipt(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ServiceReceiptDto) {
    return this.service.submitReceipt(user.id, id, dto);
  }

  @Post(':id/quote/accept')
  accept(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AcceptQuoteDto) {
    return this.service.acceptQuote(user.id, id, dto.revision);
  }

  @Post(':id/quote/decline')
  decline(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string, @Body() dto: DeclineQuoteDto) {
    return this.service.declineQuote(user.id, id, dto.reason);
  }

  @Post(':id/deposit-receipt')
  deposit(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ServiceReceiptDto) {
    return this.service.submitDepositReceipt(user.id, id, dto);
  }

  @Post(':id/cancel')
  cancel(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.cancel(user.id, id);
  }
}
