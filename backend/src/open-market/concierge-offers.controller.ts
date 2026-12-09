import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ConciergeOffersService } from './concierge-offers.service';
import { ConciergeDealsQueryDto, ConciergeFulfilmentDto, ConciergeOfferDto, ConciergeReportQueryDto, ConciergeStatusQueryDto } from './concierge-offers.dto';

/** Manual concierge offers and their fulfilment (docs/OPEN_MARKET.md «الكونسيرج اليدوي»). Admins only. */
@ApiTags('admin')
@Controller('admin/concierge')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@ApiBearerAuth()
export class ConciergeOffersController {
  constructor(private readonly offers: ConciergeOffersService) {}

  @Get('offers/status')
  @ApiOperation({ summary: 'Is manual concierge on for a country, and its default margin (Admin only)' })
  status(@Query() q: ConciergeStatusQueryDto) {
    return this.offers.status(q.countryCode);
  }

  @Post('offers')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({ summary: "Add an offer on behalf of a trader who quoted on WhatsApp; optionally shown as «مونترا» with a margin (Admin only)" })
  add(@CurrentUser('id') adminId: string, @Body() dto: ConciergeOfferDto) {
    return this.offers.addOffer(adminId, dto);
  }

  @Get('deals')
  @ApiOperation({ summary: 'Deals Montra fulfils: cost, sell, margin, fulfilment status (?status=ACTIVE|PENDING_PICKUP|PICKED_UP|DELIVERED|CANCELLED) (Admin only)' })
  deals(@Query() q: ConciergeDealsQueryDto) {
    return this.offers.deals(q.status);
  }

  @Patch('deals/:id')
  @ApiOperation({ summary: 'Move a Montra deal along: PICKED_UP → DELIVERED, or CANCELLED (Admin only)' })
  fulfil(@CurrentUser('id') adminId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ConciergeFulfilmentDto) {
    return this.offers.updateFulfilment(id, adminId, dto);
  }

  @Get('report')
  @ApiOperation({ summary: 'Weekly share of concierge offers out of all offers, and the margin of Montra deals (Admin only)' })
  report(@Query() q: ConciergeReportQueryDto) {
    return this.offers.report(q.weeks ?? 12, q.countryCode);
  }
}
