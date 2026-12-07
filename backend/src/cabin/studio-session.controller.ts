import {
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { JwtService } from '@nestjs/jwt';
import { IsString, MaxLength } from 'class-validator';
import { randomUUID } from 'crypto';
import { Request, Response } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { Public } from '../common/decorators/public.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { getJwtSecret } from '../common/config/jwt.config';
import { SESSION_COOKIES, extractSession } from '../common/auth/session-cookie';
import {
  STUDIO_EXCHANGE_SCOPE,
  STUDIO_EXCHANGE_TTL_S,
  STUDIO_SCOPE,
  STUDIO_SESSION_TTL_S,
  UsedJtiRegistry,
  studioSessionTtlS,
  unverifiedScope,
} from './studio-session';

class StudioExchangeDto {
  @IsString()
  @MaxLength(2048)
  token: string;
}

const EXCHANGE_THROTTLE = { default: { limit: 20, ttl: 60_000 } };

/**
 * Cabin Studio WebView session handoff (design: ./studio-session.ts).
 * `POST /cabin/studio-token` → one-time 10-minute exchange token for the app;
 * `POST /auth/exchange` → httpOnly storefront cookie with a studio-scoped
 * session (cabin routes + GET /auth/me only).
 */
@ApiTags('Cabin (client)')
@Controller()
export class StudioSessionController {
  /** Own signer: no module wiring, same secret as passport verifies with. */
  private readonly jwt = new JwtService({ secret: getJwtSecret() });
  private readonly used = new UsedJtiRegistry();

  constructor(private readonly prisma: PrismaService) {}

  @Post('cabin/studio-token')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('CUSTOMER')
  @ApiBearerAuth()
  @Throttle(EXCHANGE_THROTTLE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'One-time, 10-minute token the app hands to the studio WebView (exchange at POST /auth/exchange)' })
  async studioToken(@CurrentUser('id') userId: string, @Req() req: Request) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, tokenVersion: true, isActive: true },
    });
    if (!user?.isActive) throw new UnauthorizedException();
    // The parent session's class and original login travel with the exchange
    // token, so the studio session it becomes never outlives the parent's
    // absolute cap (session-policy.ts). JwtAuthGuard has verified the token.
    const parent = this.parentSession(req);
    const token = this.jwt.sign(
      {
        sub: user.id,
        tokenVersion: user.tokenVersion ?? 0,
        scope: STUDIO_EXCHANGE_SCOPE,
        jti: randomUUID(),
        ...(parent.oiat !== undefined ? { poiat: parent.oiat } : {}),
        ...(parent.cls !== undefined ? { pcls: parent.cls } : {}),
      },
      { expiresIn: STUDIO_EXCHANGE_TTL_S },
    );
    return { token, expiresIn: STUDIO_EXCHANGE_TTL_S };
  }

  /** `oiat` / `cls` of the session that called (decoded only: the guard verified it). */
  private parentSession(req: Request): { oiat?: number; cls?: string } {
    const raw = extractSession(req)?.token;
    if (!raw) return {};
    const payload: any = this.jwt.decode(raw);
    return {
      oiat: typeof payload?.oiat === 'number' ? payload.oiat : undefined,
      cls: typeof payload?.cls === 'string' ? payload.cls : undefined,
    };
  }

  @Public()
  @Post('auth/exchange')
  @Throttle(EXCHANGE_THROTTLE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Trade a studio exchange token for a studio-scoped storefront session cookie' })
  async exchange(@Body() dto: StudioExchangeDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    let payload: any;
    try {
      payload = this.jwt.verify(dto.token);
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }
    if (payload?.scope !== STUDIO_EXCHANGE_SCOPE || typeof payload.jti !== 'string' || !payload.sub) {
      throw new UnauthorizedException('Invalid token');
    }
    if (!this.used.claim(payload.jti, (payload.exp ?? 0) * 1000)) {
      throw new UnauthorizedException('Token already used');
    }
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, email: true, role: true, isActive: true, tokenVersion: true },
    });
    if (!user?.isActive || (user.tokenVersion ?? 0) !== (payload.tokenVersion ?? 0)) {
      throw new UnauthorizedException();
    }
    const ttl = studioSessionTtlS(
      typeof payload.poiat === 'number' ? { oiat: payload.poiat, cls: payload.pcls } : null,
    );
    if (ttl <= 0) throw new UnauthorizedException('Session expired');
    const session = this.jwt.sign(
      {
        sub: user.id,
        email: user.email,
        role: user.role,
        tokenVersion: user.tokenVersion ?? 0,
        scope: STUDIO_SCOPE,
        // A storefront cookie: web class, so nothing ever renews it into an
        // app session (SessionRefreshInterceptor also skips every scoped token).
        cls: 'web',
        oiat: Math.floor(Date.now() / 1000),
      },
      { expiresIn: ttl },
    );
    // Always the storefront's cookie: the studio is a storefront page.
    res.cookie(SESSION_COOKIES.client, session, { ...cookieOptions(), maxAge: ttl * 1000 });
    return { ok: true, expiresIn: ttl };
  }

  /**
   * Ends a studio session in the WebView (the app shows the studio to a guest
   * after sign-out). Clears the storefront cookie ONLY when it holds a
   * studio-scoped token, and revokes nothing: unlike /auth/logout it must not
   * sign the user out of their other devices.
   */
  @Public()
  @Delete('auth/exchange')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Clear a studio-scoped storefront session cookie (no revocation)' })
  endStudioSession(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const current = (req as any)?.cookies?.[SESSION_COOKIES.client];
    if (current && unverifiedScope(current) === STUDIO_SCOPE) {
      res.clearCookie(SESSION_COOKIES.client, cookieOptions());
      return { cleared: true };
    }
    return { cleared: false };
  }
}

function cookieOptions() {
  const production = process.env.NODE_ENV === 'production';
  return { httpOnly: true, secure: production, sameSite: (production ? 'strict' : 'lax') as 'strict' | 'lax', path: '/' };
}
