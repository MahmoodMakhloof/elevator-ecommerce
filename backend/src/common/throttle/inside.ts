import type { ExecutionContext } from '@nestjs/common';

type Req = { method?: string; headers?: Record<string, unknown>; socket?: { remoteAddress?: string } };

/**
 * Is this the site's own server reading a page's data?
 *
 * The Next.js apps read the API inside the Docker network (API_URL=http://backend:4422), all of them from one address,
 * for every visitor and every crawler. Counted per IP, a busy minute answered 429 and the site showed pages that exist
 * as missing. Everybody else comes through nginx, which always sets X-Forwarded-For (nginx/conf.d/*-proxy.inc); the
 * port is not published. Reads only: a write is counted wherever it comes from. Loopback stays counted (tests, host).
 */
export function fromInside(req: Req | undefined): boolean {
  if (!req || (req.method !== 'GET' && req.method !== 'HEAD')) return false;
  const h = req.headers ?? {};
  if (h['x-forwarded-for'] || h['x-real-ip'] || h.forwarded) return false;
  const at = (req.socket?.remoteAddress ?? '').replace(/^::ffff:/i, '');
  return /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(at);
}

/** For ThrottlerModule's `skipIf`. */
export const readsFromInside = (ctx: ExecutionContext): boolean => ctx.getType() === 'http' && fromInside(ctx.switchToHttp().getRequest<Req>());
