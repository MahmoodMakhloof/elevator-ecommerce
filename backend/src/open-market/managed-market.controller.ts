import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ManagedMarketService, type ManagedQueue } from './managed-market.service';
import { ConciergeFulfilmentDto } from './concierge-offers.dto';

export class ManagedDealsQueryDto {
  @ApiPropertyOptional({ enum: ['ALL', 'AWAITING_PAYMENT', 'AWAITING_PICKUP', 'ACTIVE', 'DELIVERED', 'CANCELLED', 'REFUND_DUE'] })
  @IsOptional()
  @IsIn(['ALL', 'AWAITING_PAYMENT', 'AWAITING_PICKUP', 'ACTIVE', 'DELIVERED', 'CANCELLED', 'REFUND_DUE'])
  queue?: ManagedQueue;
}

export class ManagedSummaryQueryDto {
  @ApiPropertyOptional({ example: 'EG' })
  @IsOptional()
  @IsString()
  @MaxLength(2)
  @Matches(/^[A-Za-z]{2}$/)
  countryCode?: string;
}

/**
 * Managed market mode, admin side (docs/OPEN_MARKET.md «وضع السوق»): what the switch means now, and the
 * queue of managed orders (payment, pickup, delivery, trader settlement). The customer's payment is
 * confirmed on the existing «فواتير مونترا» queue (`/admin/platform-charges/:id/confirm|reject`).
 */
@ApiTags('admin')
@Controller('admin/managed-market')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@ApiBearerAuth()
export class ManagedMarketAdminController {
  constructor(private readonly managed: ManagedMarketService) {}

  @Get('summary')
  @ApiOperation({ summary: 'Mode, margin and live request counts per mode for a country (Admin only)' })
  summary(@Query() q: ManagedSummaryQueryDto) {
    return this.managed.summary(q.countryCode ?? 'EG');
  }

  @Get('deals')
  @ApiOperation({ summary: 'Managed orders: payment, fulfilment and trader settlement; ?queue=AWAITING_PAYMENT|AWAITING_PICKUP|ACTIVE|DELIVERED|CANCELLED|REFUND_DUE (Admin only)' })
  deals(@Query() q: ManagedDealsQueryDto) {
    return this.managed.adminDeals(q.queue ?? 'ALL');
  }

  @Patch('deals/:id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'PICKED_UP (needs payment) → DELIVERED (books the trader payable once), or CANCELLED (Admin only)' })
  fulfil(@CurrentUser('id') adminId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ConciergeFulfilmentDto) {
    return this.managed.updateFulfilment(id, adminId, dto);
  }
}
