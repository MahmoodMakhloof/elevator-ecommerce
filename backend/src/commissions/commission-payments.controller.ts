import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { CommissionPaymentsService } from './commission-payments.service';
import { CommissionPaymentQueryDto, RejectCommissionPaymentDto } from './dto/commission-payment.dto';

/** Finance: traders' in-app dues payments (receipts to confirm or reject). */
@ApiTags('Commission payments (admin)')
@ApiBearerAuth()
@Controller('admin/commission-payments')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN', 'FINANCE')
export class CommissionPaymentsAdminController {
  constructor(private readonly payments: CommissionPaymentsService) {}

  @Get()
  list(@Query() q: CommissionPaymentQueryDto) {
    return this.payments.adminList(q.status);
  }

  @Post(':id/confirm')
  confirm(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.payments.confirm(id, user.id);
  }

  @Post(':id/reject')
  reject(@CurrentUser() user: any, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RejectCommissionPaymentDto) {
    return this.payments.reject(id, user.id, dto.reason);
  }
}
