import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { Request } from 'express';
import { PrismaService } from '../../prisma/prisma.service';
import { getJwtSecret } from '../../common/config/jwt.config';

const ACCESS_TOKEN_COOKIE = 'montra_access_token';

function extractJwtFromCookieOrHeader(req: Request): string | null {
  const cookieToken = req?.cookies?.[ACCESS_TOKEN_COOKIE];
  if (cookieToken) return cookieToken;
  return ExtractJwt.fromAuthHeaderAsBearerToken()(req);
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private prisma: PrismaService) {
    super({
      jwtFromRequest: extractJwtFromCookieOrHeader,
      ignoreExpiration: false,
      secretOrKey: getJwtSecret(),
    });
  }

  async validate(payload: any) {
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      include: {
        traderProfile: true,
      },
    });

    // trustStatus BLOCKED is NOT checked here: trust-blocked customers keep
    // account access (orders history, support, appeals) and are rejected with
    // a 403 + guidance message at order placement instead.
    if (!user || !user.isActive) {
      throw new UnauthorizedException();
    }

    if ((payload.tokenVersion ?? 0) !== (user.tokenVersion ?? 0)) {
      throw new UnauthorizedException('Token revoked');
    }

    return {
      id: user.id,
      email: user.email,
      role: user.role,
      // Belt-and-suspenders: RolesGuard re-checks isActive on the request
      // user object; without this field that check would be a silent no-op.
      isActive: user.isActive,
      traderProfile: user.traderProfile,
    };
  }
}

