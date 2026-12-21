import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy } from 'passport-jwt';
import { Request } from 'express';
import { PrismaService } from '../../prisma/prisma.service';
import { getJwtSecret } from '../../common/config/jwt.config';
import { extractSession } from '../../common/auth/session-cookie';
import { tokenAllowedFor } from '../../cabin/studio-session';
import { ACT_SCOPE, ACT_SESSION_TTL_S, isActable } from '../../common/auth/act-session';
import { ADMIN_MAX_SESSION_AGE_MS, WEB_MAX_SESSION_AGE_MS, isAdminRole, maxSessionAgeMs } from '../../common/auth/session-policy';

function extractJwtFromCookieOrHeader(req: Request): string | null {
  const token = extractSession(req)?.token ?? null;
  // Scoped tokens (Cabin Studio WebView, cabin/studio-session.ts) only
  // authenticate their own routes; anywhere else the caller is anonymous.
  if (token && !tokenAllowedFor(token, req?.method, req?.originalUrl ?? req?.url ?? '')) return null;
  return token;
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

  /** Absolute web session lifetime from the original login (oiat); app sessions: see session-policy.ts. */
  static readonly MAX_SESSION_AGE_MS = WEB_MAX_SESSION_AGE_MS;

  async validate(payload: any) {
    return validateJwtPayload(this.prisma, payload);
  }
}

/**
 * The session checks of every authenticated request, shared by the HTTP strategy and the chat
 * socket handshake (market-chat/): expiry caps, active user, deactivated business, revoked token.
 * Returns the request user, or throws UnauthorizedException.
 */
export async function validateJwtPayload(prisma: PrismaService, payload: any) {
  // The refresh interceptor stops renewing at the cap, but its last renewal
  // is a fresh full-length token, so the token's own exp alone let a session
  // outlive it. Same caps as the interceptor (session-policy.ts): web 30 days,
  // app 180 days. Tokens minted before oiat existed are bounded by exp.
  if (
    typeof payload?.oiat === 'number' &&
    Date.now() - payload.oiat * 1000 > maxSessionAgeMs(payload)
  ) {
    throw new UnauthorizedException('Session expired');
  }

  const user = await prisma.user.findUnique({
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

  // SEC-4: the cap above keys off the role inside the token. Re-apply the
  // 12-hour ADMIN cap using the role stored in the database, so a token minted
  // under another role (or an older 30-day admin token) cannot outlive it.
  if (isAdminRole(user.role)) {
    const issuedSec = typeof payload?.oiat === 'number' ? payload.oiat : payload?.iat;
    if (typeof issuedSec === 'number' && Date.now() - issuedSec * 1000 > ADMIN_MAX_SESSION_AGE_MS) {
      throw new UnauthorizedException('Session expired');
    }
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

  const actingAdmin = payload?.scope === ACT_SCOPE || payload?.act ? await actingAdminOf(prisma, payload, user.role) : null;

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
    // Admin two-factor (SEC-11): AdminTotpEnforcementGuard restricts an
    // unenrolled admin when the "required" setting is on.
    totpEnabledAt: user.totpEnabledAt ?? null,
    traderProfile: user.traderProfile,
    // Set only while an admin works as this account (common/auth/act-session.ts).
    ...(actingAdmin ? { actingAdmin } : {}),
  };
}

/**
 * The admin behind an act-as token, re-read on every request: demoted, disabled or signed out
 * (tokenVersion) ends the session at once, and it never outlives its 2 hours nor opens a staff account.
 */
async function actingAdminOf(prisma: PrismaService, payload: any, targetRole: string): Promise<{ id: string; name: string; until: string | null }> {
  const age = typeof payload?.oiat === 'number' ? Date.now() / 1000 - payload.oiat : Infinity;
  if (payload?.scope !== ACT_SCOPE || typeof payload?.act !== 'string' || age > ACT_SESSION_TTL_S || !isActable(targetRole)) {
    throw new UnauthorizedException('Session expired');
  }
  const admin = await prisma.user.findUnique({ where: { id: payload.act }, select: { id: true, name: true, role: true, isActive: true, tokenVersion: true } });
  if (!admin || !admin.isActive || !isAdminRole(admin.role) || (admin.tokenVersion ?? 0) !== payload.actTv) {
    throw new UnauthorizedException('Session expired');
  }
  return { id: admin.id, name: admin.name, until: typeof payload.exp === 'number' ? new Date(payload.exp * 1000).toISOString() : null };
}
