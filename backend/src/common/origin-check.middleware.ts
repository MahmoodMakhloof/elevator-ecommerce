import { NextFunction, Request, Response } from 'express';
import { SESSION_COOKIES, isAppClientRequest } from './auth/session-cookie';
import { ACT_COOKIES } from './auth/act-session';

const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const SESSION_COOKIE_NAMES = new Set<string>([...Object.values(SESSION_COOKIES), ...Object.values(ACT_COOKIES)]);

/**
 * Paths exempt from the check. Neither is ever called by a browser with a
 * session cookie: the WhatsApp webhook is authenticated by HMAC, health is
 * read-only probing.
 */
const EXEMPT_PATH = /^\/(?:api\/v1\/)?(?:whatsapp\/webhook|health)(?:\/|$|\?)/;

function originOf(value: string | undefined): string | null {
  if (!value) return null;
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

/**
 * CSRF defence in depth for cookie-authenticated writes.
 *
 * Session cookies are SameSite=strict, but "same site" is montralift.com and
 * every sub-domain under it — including the staging hosts (test-*.montralift.com).
 * A compromised or malicious page on any of them could still make a
 * cookie-bearing request. So: an unsafe method that carries a session cookie
 * must name an allow-listed Origin (or, when a browser omits Origin, a Referer
 * whose origin is allow-listed). Bearer-token callers and cookie-less requests
 * (server-to-server, webhooks) are unaffected.
 */
export function originCheckMiddleware(allowedOrigins: string[]) {
  const allowed = new Set(allowedOrigins);
  return (req: Request, res: Response, next: NextFunction) => {
    if (!UNSAFE_METHODS.has(req.method)) return next();

    const path = req.originalUrl || req.url || '';
    if (EXEMPT_PATH.test(path)) return next();

    const cookies = (req as any).cookies ?? {};
    const carriesSession = Object.keys(cookies).some((name) => SESSION_COOKIE_NAMES.has(name));
    if (!carriesSession) return next();
    // A mobile app request authenticates with its Bearer header or not at all
    // (extractSession never reads a cookie for it), so a stray WebView cookie
    // must not 403 it — signed-out sign-in calls included.
    if (isAppClientRequest(req)) return next();

    const origin =
      originOf(req.headers.origin as string | undefined) ??
      originOf(req.headers.referer as string | undefined);

    if (origin && allowed.has(origin)) return next();

    res.status(403).json({
      statusCode: 403,
      message: 'Forbidden: request origin is not allowed',
      error: 'Forbidden',
    });
  };
}
