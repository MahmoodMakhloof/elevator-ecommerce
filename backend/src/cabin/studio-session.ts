/**
 * Short-lived, studio-scoped sessions for the Cabin Studio WebView in the
 * customer app (mobile/apps/customer/app/project/studio.tsx).
 *
 * The app used to inject its 30-day session token into the storefront page,
 * so the token lived in the page's JS context while the studio was open.
 * Now:
 *
 * 1. The app calls `POST /cabin/studio-token` (Bearer session) and gets an
 *    EXCHANGE token: a JWT with `scope: "studio-exchange"`, valid
 *    STUDIO_EXCHANGE_TTL_S (10 min), usable once.
 * 2. The injected page script posts it to `POST /auth/exchange` (credentials
 *    included). The API answers with an httpOnly session cookie for the
 *    storefront holding a STUDIO token (`scope: "studio"`, `cls: "web"`,
 *    STUDIO_SESSION_TTL_S, cut short so it never outlives the parent app
 *    session's absolute cap — the exchange token carries `poiat`/`pcls`),
 *    and forgets nothing else: page JS never sees a reusable credential.
 * 3. Every request is filtered in the JWT extractor (jwt.strategy.ts):
 *    - an exchange token never authenticates anything;
 *    - a studio token authenticates only cabin routes and GET /auth/me.
 *      Elsewhere the caller is anonymous (401 on guarded routes).
 * 4. When the app shows the studio to a guest (signed out), the injected
 *    script calls `DELETE /auth/exchange`, which clears the storefront cookie
 *    only if it holds a studio token (never revokes anything), so the WebView
 *    does not stay signed in as the previous user.
 *    SessionRefreshInterceptor never renews a scoped token into a full one.
 */

import { maxSessionAgeMs } from '../common/auth/session-policy';
import { ACT_SCOPE } from '../common/auth/act-session';

export const STUDIO_EXCHANGE_SCOPE = 'studio-exchange';
export const STUDIO_SCOPE = 'studio';

/** Exchange token lifetime: long enough for the WebView to load, short enough to be useless later. */
export const STUDIO_EXCHANGE_TTL_S = 10 * 60;
/** Cookie session the exchange establishes: one studio sitting. Not renewable. */
export const STUDIO_SESSION_TTL_S = 4 * 60 * 60;

/**
 * Routes a studio session may call (path after the global prefix, no query).
 * `/cabin/studio-token` is excluded: a studio session cannot mint more.
 */
export function studioScopeAllows(method: string, path: string): boolean {
  const p = path.replace(/[?#].*$/, '').replace(/\/+$/, '');
  const m = (method || 'GET').toUpperCase();
  if (/^\/cabin\/studio-token$/.test(p)) return false;
  if (/^\/cabin(\/|$)/.test(p)) return true;
  if (p === '/auth/me') return m === 'GET';
  return false;
}

/**
 * Seconds the studio session may live, given the parent (app) session it was
 * minted from: never past STUDIO_SESSION_TTL_S, and never past the parent's
 * absolute cap (session-policy.ts: app 180 days, web 30 days from the original
 * login), so a studio cookie cannot outlive the session that asked for it.
 * 0 when the parent is already past its cap. Parents without `oiat` (legacy
 * tokens) are bounded by the studio TTL alone.
 */
export function studioSessionTtlS(
  parent: { oiat?: unknown; cls?: unknown } | null | undefined,
  nowMs = Date.now(),
): number {
  if (typeof parent?.oiat !== 'number') return STUDIO_SESSION_TTL_S;
  const left = Math.floor((parent.oiat * 1000 + maxSessionAgeMs(parent) - nowMs) / 1000);
  return Math.max(0, Math.min(STUDIO_SESSION_TTL_S, left));
}

/** Strips the API's global prefix (`/api/v1`) from a request URL. */
export function routePath(originalUrl: string, prefix = process.env.API_PREFIX || 'api/v1'): string {
  const path = (originalUrl || '/').replace(/[?#].*$/, '');
  const pre = '/' + prefix.replace(/^\/+|\/+$/g, '');
  return path === pre ? '/' : path.startsWith(pre + '/') ? path.slice(pre.length) : path;
}

/**
 * Reads `scope` from a JWT WITHOUT verifying it. Only ever used to REFUSE a
 * token (verification still happens in passport); a forged scope-less token
 * fails signature verification anyway.
 */
export function unverifiedScope(token: string | null | undefined): string | null {
  if (!token) return null;
  const part = token.split('.')[1];
  if (!part) return null;
  try {
    const json = Buffer.from(part.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
    const scope = JSON.parse(json)?.scope;
    return typeof scope === 'string' ? scope : null;
  } catch {
    return null;
  }
}

/** Whether a request may authenticate with this token at all (scope vs route). */
export function tokenAllowedFor(token: string, method: string, originalUrl: string): boolean {
  const scope = unverifiedScope(token);
  if (!scope) return true;
  if (scope === STUDIO_SCOPE) return studioScopeAllows(method, routePath(originalUrl));
  // An admin acting as this account: whole site, minus what ActAsGuard refuses (act-as/).
  if (scope === ACT_SCOPE) return true;
  // studio-exchange and any unknown scope never authenticate a request.
  return false;
}

/**
 * Single use for exchange tokens, per API instance (in memory, pruned on
 * expiry). With several instances a token could be replayed on another one
 * within its 10 minutes; it still only yields a studio-scoped session.
 */
export class UsedJtiRegistry {
  private used = new Map<string, number>();

  /** Records the jti; false when it was already used. */
  claim(jti: string, expiresAtMs: number, now = Date.now()): boolean {
    for (const [k, exp] of this.used) if (exp <= now) this.used.delete(k);
    if (this.used.has(jti)) return false;
    this.used.set(jti, expiresAtMs);
    return true;
  }
}
