import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../common/decorators/public.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../common/guards/optional-jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { QuoteRequestsService } from './quote-requests.service';
import { QuoteToMarketService } from './quote-to-market.service';
import { CartToMarketDto } from './dto/cart-to-market.dto';
import { quoteRequestsGone } from './quote-retired';
import {
  DeclineQuoteAccessDto,
  QuoteAccessDto,
  QuoteRequestListQueryDto,
  SendQuoteDto,
  UpdateQuoteNotesDto,
  UpdateQuotePaymentDto,
  UpdateQuoteStatusDto,
} from './dto/quote-request.dto';

const submitLimit = {
  default: {
    limit: parseInt(process.env.QUOTE_REQUEST_RATE_LIMIT || '10', 10),
    ttl: parseInt(process.env.QUOTE_REQUEST_RATE_LIMIT_TTL_MS || '3600000', 10),
  },
};
/** Opening a request by reference + mobile is guessable in principle: keep it slow. */
const accessLimit = {
  default: {
    limit: parseInt(process.env.QUOTE_ACCESS_RATE_LIMIT || '30', 10),
    ttl: 60_000,
  },
};

/**
 * The storefront's quote requests. Retired for new use (quote-retired.ts):
 * POST /quote-requests answers 410 QUOTE_REQUESTS_RETIRED and unpriced cart
 * items go to the open market via POST /quote-requests/to-market. Existing
 * requests stay readable (access, accept/decline, mine) and in admin.
 */
@ApiTags('Quote requests')
@Controller('quote-requests')
export class QuoteRequestsController {
  constructor(
    private readonly service: QuoteRequestsService,
    private readonly toMarket: QuoteToMarketService,
  ) {}

  /** Unpriced cart items → one open-market multi-line request (sign-in required). */
  @Post('to-market')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @HttpCode(201)
  @Throttle(submitLimit)
  @ApiOperation({ summary: 'Post the unpriced cart items to the open market (multi-line request)' })
  sendToMarket(@Body() dto: CartToMarketDto, @CurrentUser('id') userId: string) {
    return this.toMarket.create(userId, dto);
  }

  @Post()
  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @HttpCode(201)
  @Throttle(submitLimit)
  @ApiOperation({ summary: 'Send the cart as a quote request (guest or signed in)' })
  submit(@Body() _body: unknown) {
    // Retired for new use; the service method stays for the history specs.
    throw quoteRequestsGone();
  }

  @Post('access')
  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @HttpCode(200)
  @Throttle(accessLimit)
  @ApiOperation({ summary: 'Open a request by its link token, reference + mobile, or id (signed in)' })
  view(@Body() dto: QuoteAccessDto, @CurrentUser('id') userId?: string) {
    return this.service.view(dto, userId);
  }

  @Post('access/accept')
  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @HttpCode(200)
  @Throttle(accessLimit)
  @ApiOperation({ summary: 'Accept the quote' })
  accept(@Body() dto: QuoteAccessDto, @CurrentUser('id') userId?: string) {
    return this.service.accept(dto, userId);
  }

  @Post('access/decline')
  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @HttpCode(200)
  @Throttle(accessLimit)
  @ApiOperation({ summary: 'Decline the quote, or withdraw a request not priced yet' })
  decline(@Body() dto: DeclineQuoteAccessDto, @CurrentUser('id') userId?: string) {
    return this.service.decline(dto, userId);
  }

  @Get('mine')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: "The signed-in customer's quote requests" })
  mine(@CurrentUser('id') userId: string) {
    return this.service.mine(userId);
  }
}

@ApiTags('Quote requests (admin)')
@ApiBearerAuth()
@Controller('admin/quote-requests')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class AdminQuoteRequestsController {
  constructor(private readonly service: QuoteRequestsService) {}

  @Get()
  @ApiOperation({ summary: 'Quote requests queue' })
  list(@Query() query: QuoteRequestListQueryDto) {
    return this.service.list(query);
  }

  @Get(':id')
  detail(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.adminDetail(id);
  }

  @Put(':id/quote')
  @ApiOperation({ summary: 'Price every line and send the quote to the customer' })
  sendQuote(@Param('id', ParseUUIDPipe) id: string, @Body() dto: SendQuoteDto, @CurrentUser('id') adminId: string) {
    return this.service.sendQuote(id, dto, adminId);
  }

  @Patch(':id/status')
  updateStatus(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateQuoteStatusDto) {
    return this.service.updateStatus(id, dto);
  }

  @Patch(':id/payment')
  updatePayment(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateQuotePaymentDto) {
    return this.service.updatePayment(id, dto);
  }

  @Patch(':id/notes')
  updateNotes(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateQuoteNotesDto) {
    return this.service.updateNotes(id, dto);
  }
}
