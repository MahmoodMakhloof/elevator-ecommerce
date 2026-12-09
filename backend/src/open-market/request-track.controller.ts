import { Controller, Get, Header, Headers, Param, ParseUUIDPipe, Post, Req, UseInterceptors } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../common/decorators/public.decorator';
import { SignMarketMediaInterceptor } from './sign-media.interceptor';
import { RequestTrackService } from './request-track.service';

/**
 * «تابع عروضك بلا تسجيل»: the customer follows ONE request from the signed link we sent on WhatsApp.
 * No account, no JWT: the token is the credential, bound to one request. Never cached; never logged.
 */
@ApiTags('Open market (public)')
@Controller('public/market/t')
@UseInterceptors(SignMarketMediaInterceptor)
export class RequestTrackController {
  constructor(private readonly track: RequestTrackService) {}

  private who(req: { ip?: string; headers?: Record<string, unknown> }) {
    const xff = String(req.headers?.['x-forwarded-for'] ?? '').split(',')[0]?.trim();
    return { ip: req.ip || xff || null };
  }

  @Public()
  @Header('Cache-Control', 'private, no-store')
  @Header('Referrer-Policy', 'no-referrer')
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @Get(':token')
  @ApiOperation({ summary: 'The request and its offers as the customer sees them signed in (contacts stay masked)' })
  view(@Param('token') token: string, @Req() req: any, @Headers('user-agent') _ua?: string) {
    return this.track.view(token, this.who(req));
  }

  @Public()
  @Header('Cache-Control', 'private, no-store')
  @Header('Referrer-Policy', 'no-referrer')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post(':token/offers/:offerId/contact')
  @ApiOperation({ summary: 'Reveal ONE trader\'s contact after an explicit tap (same as POST /market/offers/:id/contact)' })
  reveal(@Param('token') token: string, @Param('offerId', ParseUUIDPipe) offerId: string, @Req() req: any) {
    return this.track.reveal(token, offerId, this.who(req));
  }
}
