import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy } from 'passport-jwt';
import { Request } from 'express';
import { PrismaService } from '../../prisma/prisma.service';
import { getJwtSecret } from '../../common/config/jwt.config';
import { extractSession } from '../../common/auth/session-cookie';

function extractJwtFromCookieOrHeader(req: Request): string | null {
  return extractSession(req)?.token ?? null;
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

    // Suppliers and cabin manufacturers share TraderProfile. An admin
    // deactivating the profile (not the user row) must lock them out at once;
    // otherwise a deactivated supplier keeps a working session until expiry.
    if (user.traderProfile && user.traderProfile.isActive === false) {
      throw new UnauthorizedException('Account deactivated');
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
      // Read from the database on every request, never from the token, so
      // revoking the flag locks the account out of SuperAdminGuard at once
      // instead of at token expiry.
      isSuperAdmin: user.isSuperAdmin,
      traderProfile: user.traderProfile,
    };
  }
}

