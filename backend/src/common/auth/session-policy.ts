/**
 * Session lifetimes, one source for JwtStrategy and SessionRefreshInterceptor
 * (security audit 2026-12-07: the interceptor renewed app tokens up to 180
 * days while the strategy rejected every session older than 30 days, so app
 * users were silently signed out at day 30 and the "180 days" never existed).
 *
 * Chosen policy (secure and usable):
 *  - web (cookie, `cls: 'web'`): token life JWT_EXPIRE (30 d), renewed past
 *    half-life, ABSOLUTE cap 30 days from the original login (oiat);
 *  - app (Bearer, `cls: 'app'`): token life 30 days, renewed past half-life
 *    on any request → a ROLLING 30-day inactivity timeout; ABSOLUTE cap
 *    180 days from the original login, after which the user signs in again
 *    (one WhatsApp code twice a year).
 * The class is set when the session is created (login / OTP verify with
 * client=app) and carried through renewals; a web token can never be renewed
 * into an app session. Tokens minted before `cls` existed are treated as web
 * (30-day cap), except that the app renewal path upgrades one still inside
 * 30 days, so phones signed in before this change are not logged out.
 */
export const DAY_MS = 24 * 60 * 60 * 1000;
export const WEB_MAX_SESSION_AGE_MS = 30 * DAY_MS;
export const APP_MAX_SESSION_AGE_MS = 180 * DAY_MS;
/** App token lifetime = the inactivity timeout. */
export const APP_TOKEN_TTL = '30d';
export const APP_TOKEN_TTL_MS = 30 * DAY_MS;

/**
 * ADMIN sessions (SEC-4): a stolen admin cookie or token must not stay useful
 * for a month. ADMIN tokens live 12 hours, are never renewed, and the absolute
 * cap from the original login is the same 12 hours for web AND app sessions.
 * Every other role keeps the policy above.
 */
export const ADMIN_MAX_SESSION_AGE_MS = 12 * 60 * 60 * 1000;
export const ADMIN_TOKEN_TTL = '12h';

export const isAdminRole = (role: unknown): boolean => role === 'ADMIN';

export type SessionClass = 'app' | 'web';

export function sessionClass(payload: { cls?: unknown } | null | undefined): SessionClass {
  return payload?.cls === 'app' ? 'app' : 'web';
}

/** The absolute cap for a token payload. */
export function maxSessionAgeMs(payload: { cls?: unknown; role?: unknown } | null | undefined): number {
  if (isAdminRole(payload?.role)) return ADMIN_MAX_SESSION_AGE_MS;
  return sessionClass(payload) === 'app' ? APP_MAX_SESSION_AGE_MS : WEB_MAX_SESSION_AGE_MS;
}
