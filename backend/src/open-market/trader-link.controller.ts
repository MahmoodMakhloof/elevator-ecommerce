import { Body, Controller, Get, Header, Headers, Param, Post, Put, Req, UseInterceptors } from '@nestjs/common';
import { ApiOperation, ApiTags, OmitType } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../common/decorators/public.decorator';
import { SignMarketMediaInterceptor } from './sign-media.interceptor';
import { SubmitOfferDto } from './dto/open-market.dto';
import { DeclineRequestDto } from './dto/seller-ops.dto';
import { TraderLinkService } from './trader-link.service';

/** The link takes no files (uploads need a signed-in account). */
export class LinkSubmitOfferDto extends OmitType(SubmitOfferDto, ['attachments'] as const) {}

/**
 * «رد بلا تسجيل»: a trader answers ONE request from the signed link the market sent
 * (WhatsApp button / notice). No account, no JWT: the token is the credential, bound to one
 * dispatch (docs/OPEN_MARKET.md). Never cached; the token is never logged.
 */
@ApiTags('Open market (public)')
@Controller('public/market/r')
@UseInterceptors(SignMarketMediaInterceptor)
export class TraderLinkController {
  constructor(private readonly links: TraderLinkService) {}

  private who(req: { ip?: string; headers?: Record<string, unknown> }, ua?: string) {
    // Behind the reverse proxy `req.ip` is already the client (trust proxy); first XFF hop as a fallback.
    const xff = String(req.headers?.['x-forwarded-for'] ?? '').split(',')[0]?.trim();
    return { ip: req.ip || xff || null, userAgent: ua ?? null };
  }

  @Public()
  @Header('Cache-Control', 'private, no-store')
  @Header('Referrer-Policy', 'no-referrer')
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @Get(':token')
  @ApiOperation({ summary: 'The request behind a trader reply link (masked like the app) + the link state' })
  view(@Param('token') token: string, @Req() req: any, @Headers('user-agent') ua?: string) {
    return this.links.view(token, this.who(req, ua));
  }

  @Public()
  @Header('Cache-Control', 'private, no-store')
  @Header('Referrer-Policy', 'no-referrer')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Put(':token/offer')
  @ApiOperation({ summary: 'Send (or, inside the edit window, edit) the offer from the link: same rules as PUT /trader/market/requests/:id/offer' })
  offer(@Param('token') token: string, @Body() dto: LinkSubmitOfferDto, @Req() req: any, @Headers('user-agent') ua?: string) {
    return this.links.offer(token, dto, this.who(req, ua));
  }

  @Public()
  @Header('Cache-Control', 'private, no-store')
  @Header('Referrer-Policy', 'no-referrer')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post(':token/decline')
  @ApiOperation({ summary: '«غير متوفر» from the link: same as POST /trader/market/requests/:id/decline' })
  decline(@Param('token') token: string, @Body() dto: DeclineRequestDto, @Req() req: any, @Headers('user-agent') ua?: string) {
    return this.links.decline(token, dto ?? {}, this.who(req, ua));
  }
}
