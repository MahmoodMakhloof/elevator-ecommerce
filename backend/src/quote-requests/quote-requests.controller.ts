import { All, Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiBearerAuth, ApiExcludeEndpoint, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../common/decorators/public.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { QuoteToMarketService } from './quote-to-market.service';
import { CartToMarketDto } from './dto/cart-to-market.dto';
import { quoteRequestsGone } from './quote-retired';

const submitLimit = {
  default: {
    limit: parseInt(process.env.QUOTE_REQUEST_RATE_LIMIT || '10', 10),
    ttl: parseInt(process.env.QUOTE_REQUEST_RATE_LIMIT_TTL_MS || '3600000', 10),
  },
};

/**
 * Unpriced cart items → the open market (POST /quote-requests/to-market).
 *
 * The old manual quote requests (Montra priced a cart by hand) are removed and
 * their data archived (docs/ARCHIVE.md). Every other /quote-requests route
 * answers 410 QUOTE_REQUESTS_RETIRED for one release so old app builds get a
 * clear error; then the stub goes.
 */
@ApiTags('Quote requests')
@Controller('quote-requests')
export class QuoteRequestsController {
  constructor(private readonly toMarket: QuoteToMarketService) {}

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

  @All(['', 'mine', 'access', 'access/accept', 'access/decline'])
  @Public()
  @ApiExcludeEndpoint()
  retired(): never {
    throw quoteRequestsGone();
  }
}
