import { Request, Response } from 'express';
import { ExtractJwt } from 'passport-jwt';

/**
 * Which front-end a request came from.
 *
 * All three apps (storefront, trader dashboard, admin panel) are served from
 * separate hosts but talk to ONE API host, so the browser keeps a single cookie
 * jar for them. While every app stored its session under the same cookie name,
 * signing into one silently overwrote the others: the admin panel's next
 * request carried the trader's token and the API answered 403 "Forbidden
 * resource", forcing a re-login (which then broke the trader tab instead).
 *
 * Giving each app its own cookie name keeps the three sessions independent.
 */
export type AppAudience = 'admin' | 'trader' | 'client';

export const SESSION_COOKIES: Record<AppAudience, string> = {
  admin: 'montra_admin_token',
  trader: 'montra_trader_token',
  // The storefront keeps the original name so customer sessions that predate
  // this change survive the deploy.
  client: 'montra_access_token',
};

/**
 * The pre-split cookie name. Sessions issued before this change carry only
 * this one, whatever app they belong to, so it stays readable as a fallback.
 */
export const LEGACY_SESSION_COOKIE = 'montra_access_token';

/** Header a front-end sets to name itself explicitly. */
export const APP_AUDIENCE_HEADER = 'x-montra-app';

const AUDIENCES: AppAudience[] = ['admin', 'trader', 'client'];

function audienceFromHost(host: string): AppAudience | null {
  // admin.montralift.com, test-admin.montralift.com, admin.localhost, ...
  const [name] = host.toLowerCase().split(':');
  const labels = name.split('.');
  const first = labels[0] ?? '';
  if (first === 'admin' || first.endsWith('-admin')) return 'admin';
  if (first === 'trader' || first.endsWith('-trader')) return 'trader';
  return null;
}

function hostOf(url: string | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).host;
  } catch {
    return null;
  }
}

/**
 * Best-effort answer to "which dashboard is this request from?".
 *
 * The explicit header wins; otherwise the Origin (or Referer) host is mapped by
 * its sub-domain. Anything unrecognised is treated as the storefront, which is
 * also the audience that owns the legacy cookie name.
 */
export function resolveAudience(req: Request): AppAudience {
  const declared = req?.headers?.[APP_AUDIENCE_HEADER];
  const value = (Array.isArray(declared) ? declared[0] : declared)
    ?.toString()
    .trim()
    .toLowerCase();
  if (value && (AUDIENCES as string[]).includes(value)) {
    return value as AppAudience;
  }

  const host =
    hostOf(req?.headers?.origin as string | undefined) ??
    hostOf(req?.headers?.referer as string | undefined);
  if (host) {
    const fromHost = audienceFromHost(host);
    if (fromHost) return fromHost;
  }

  return 'client';
}

export function sessionCookieName(req: Request): string {
  return SESSION_COOKIES[resolveAudience(req)];
}

export interface ExtractedSession {
  token: string;
  /** The cookie the token arrived in, or null when it came from a header. */
  cookieName: string | null;
}

/**
 * Pulls the caller's token from (in order) this app's cookie, the legacy shared
 * cookie, then the Authorization header.
 */
export function extractSession(req: Request): ExtractedSession | null {
  const cookies = (req as any)?.cookies ?? {};

  const name = sessionCookieName(req);
  if (cookies[name]) {
    return { token: cookies[name], cookieName: name };
  }

  if (cookies[LEGACY_SESSION_COOKIE]) {
    return {
      token: cookies[LEGACY_SESSION_COOKIE],
      cookieName: LEGACY_SESSION_COOKIE,
    };
  }

  const bearer = ExtractJwt.fromAuthHeaderAsBearerToken()(req);
  return bearer ? { token: bearer, cookieName: null } : null;
}

const TTL_UNITS: Record<string, number> = {
  s: 1000,
  m: 60 * 1000,
  h: 60 * 60 * 1000,
  d: 24 * 60 * 60 * 1000,
};

export const DEFAULT_JWT_EXPIRE = '30d';

/**
 * How long a session lasts, in ms, parsed from the same JWT_EXPIRE value the
 * token is signed with. The cookie and the token must expire together —
 * a cookie that dies first logs the user out while their token is still valid.
 */
export function sessionTtlMs(expiresIn = process.env.JWT_EXPIRE): number {
  const raw = (expiresIn || DEFAULT_JWT_EXPIRE).toString().trim();
  const match = /^(\d+)\s*([smhd])?$/i.exec(raw);
  if (!match) {
    // Unparseable value: fall back to the default rather than issuing a cookie
    // with a nonsensical lifetime.
    return sessionTtlMs(DEFAULT_JWT_EXPIRE);
  }
  const amount = Number(match[1]);
  const unit = (match[2] ?? 's').toLowerCase();
  return amount * TTL_UNITS[unit];
}

function cookieOptions() {
  const isProduction = process.env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    secure: isProduction,
    // Same-site for montralift.com and its sub-domains, so 'strict' still lets
    // the dashboards reach the API while blocking third-party CSRF.
    sameSite: (isProduction ? 'strict' : 'lax') as 'strict' | 'lax',
    path: '/',
  };
}

export function setSessionCookie(
  req: Request,
  res: Response,
  token: string,
): void {
  res.cookie(sessionCookieName(req), token, {
    ...cookieOptions(),
    maxAge: sessionTtlMs(),
  });
}

/**
 * Signs out of THIS dashboard only. Clearing the other apps' cookies here would
 * reintroduce the bug this split exists to fix, from the other direction.
 */
export function clearSessionCookie(req: Request, res: Response): void {
  const { maxAge, ...options } = { ...cookieOptions(), maxAge: 0 };
  res.clearCookie(sessionCookieName(req), options);

  // A session created before the split lives in the legacy cookie; leave it
  // alone for the storefront (which owns that name) but clear it for the
  // dashboards, otherwise logging out of admin appears to do nothing.
  if (sessionCookieName(req) !== LEGACY_SESSION_COOKIE) {
    res.clearCookie(LEGACY_SESSION_COOKIE, options);
  }
}
