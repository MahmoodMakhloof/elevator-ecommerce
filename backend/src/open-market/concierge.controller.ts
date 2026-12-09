import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ConciergeService } from './concierge.service';
import { ConciergeLookupQueryDto, ConciergeRequestDto } from './concierge.dto';

/**
 * Admin concierge: turn a WhatsApp chat or a phone call into a request for the customer
 * (docs/OPEN_MARKET.md «الكونسيرج»). Admins only; also capped per admin per hour by a setting.
 */
@ApiTags('admin')
@Controller('admin/concierge')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@ApiBearerAuth()
export class ConciergeController {
  constructor(private readonly concierge: ConciergeService) {}

  @Get('lookup')
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOperation({ summary: 'Who a phone number is: a customer with an account, a shadow customer, or new (Admin only)' })
  lookup(@Query() q: ConciergeLookupQueryDto) {
    return this.concierge.lookup(q.phone, q.countryCode);
  }

  @Get('requests')
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOperation({ summary: 'Requests admins opened for customers, newest first (Admin only)' })
  recent() {
    return this.concierge.recent();
  }

  @Post('requests')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({ summary: 'Open a part request for a customer from a WhatsApp chat or a phone call (Admin only)' })
  create(@CurrentUser('id') adminId: string, @Body() dto: ConciergeRequestDto) {
    return this.concierge.create(adminId, dto);
  }
}
