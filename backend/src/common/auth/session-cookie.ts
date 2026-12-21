import { Request, Response } from 'express';
import { ExtractJwt } from 'passport-jwt';
import { ADMIN_MAX_SESSION_AGE_MS, isAdminRole } from './session-policy';
import { ACT_COOKIES, ACT_SESSION_TTL_S, ActAudience } from './act-session';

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

/** The act-as cookie of the app this request comes from; the admin panel has none. */
export function actCookieName(req: Request): string | null {
  const audience = resolveAudience(req);
  return audience === 'admin' ? null : ACT_COOKIES[audience];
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
/**
 * A request from the Montra mobile apps carrying its own Bearer token
 * (X-Montra-Client: customer-app / business-app). Browsers cannot send that
 * header cross-site without a CORS preflight, and it is not in the API's
 * allowed headers, so it cannot be forged by another site.
 */
export function isAppBearerRequest(req: Request): boolean {
  return isAppClientRequest(req) && !!ExtractJwt.fromAuthHeaderAsBearerToken()(req);
}

/**
 * Any request from the Montra mobile apps (X-Montra-Client: customer-app /
 * business-app), with or without a Bearer token. The apps never authenticate
 * with a cookie: on Android the native HTTP stack shares the WebView cookie
 * jar, so after the Cabin Studio has run, a studio-scoped storefront cookie
 * rides along on every native request — including the signed-out ones
 * (OTP request/verify). Such a request must neither authenticate with that
 * cookie nor be refused by the CSRF origin check for carrying it.
 * The header is not in the API's CORS allow-list, so a web page on another
 * origin cannot send it.
 */
export function isAppClientRequest(req: Request): boolean {
  const client = req?.headers?.['x-montra-client'];
  const name = Array.isArray(client) ? client[0] : client;
  return typeof name === 'string' && /^[a-z]+-app$/.test(name);
}

export function extractSession(req: Request): ExtractedSession | null {
  // The apps authenticate with their Bearer token. On Android the WebView
  // cookie jar (Cabin Studio signs a studio-scoped storefront cookie) is shared
  // with native networking, so such a cookie can ride along on an app request;
  // reading it first made every app call anonymous (401 → signed out) once the
  // studio had been opened. For an app request the header wins.
  // A signed-out app request (no Bearer) is anonymous: never the stray cookie.
  if (isAppClientRequest(req)) {
    const bearer = ExtractJwt.fromAuthHeaderAsBearerToken()(req);
    return bearer ? { token: bearer, cookieName: null } : null;
  }
  const cookies = (req as any)?.cookies ?? {};

  // Only this app's own cookie. The shared pre-split name is the storefront's
  // live cookie, so a dashboard falling back to it authenticated as whichever
  // customer was signed in to the same browser. Pre-split sessions have all
  // expired or been migrated by SessionRefreshInterceptor since the split.
  // An admin working as a customer / trader (act-session.ts): wins while it exists.
  const actName = actCookieName(req);
  if (actName && cookies[actName]) {
    return { token: cookies[actName], cookieName: actName };
  }

  const name = sessionCookieName(req);
  if (cookies[name]) {
    return { token: cookies[name], cookieName: name };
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

/**
 * Cookie lifetime for a freshly signed token: the configured session length,
 * capped at 12 hours for ADMIN tokens so the cookie dies with the token
 * (SEC-4). The role is read from the token this server just signed, never from
 * anything the client sent.
 */
export function sessionTtlMsForToken(token: string): number {
  const base = sessionTtlMs();
  try {
    const payload = JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString('utf8'));
    if (isAdminRole(payload?.role)) return Math.min(base, ADMIN_MAX_SESSION_AGE_MS);
  } catch {
    // Not a decodable JWT: fall through to the default lifetime.
  }
  return base;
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
    maxAge: sessionTtlMsForToken(token),
  });
  // Somebody signed in for real: an act-as cookie left behind would hide the new session.
  const act = actCookieName(req);
  if (act && (req as any)?.cookies?.[act]) res.clearCookie(act, cookieOptions());
}

/** Starts an act-as session for one app (called from the admin panel, for the storefront or the trader portal). */
export function setActCookie(res: Response, audience: ActAudience, token: string): void {
  res.cookie(ACT_COOKIES[audience], token, { ...cookieOptions(), maxAge: ACT_SESSION_TTL_S * 1000 });
}

/** Ends the act-as session of the app this request comes from. False when there was none. */
export function clearActCookie(req: Request, res: Response): boolean {
  const name = actCookieName(req);
  if (!name || !(req as any)?.cookies?.[name]) return false;
  res.clearCookie(name, cookieOptions());
  return true;
}

/**
 * Signs out of THIS dashboard only. Clearing the other apps' cookies here would
 * reintroduce the bug this split exists to fix, from the other direction.
 */
export function clearSessionCookie(req: Request, res: Response): void {
  const { maxAge, ...options } = { ...cookieOptions(), maxAge: 0 };
  // Never the storefront's cookie from a dashboard: that signed customers out
  // of the store whenever someone logged out of admin in the same browser.
  res.clearCookie(sessionCookieName(req), options);
}
