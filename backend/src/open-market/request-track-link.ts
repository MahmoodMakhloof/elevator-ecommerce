import { createHmac, timingSafeEqual } from 'crypto';
import { getJwtSecret } from '../common/config/jwt.config';

/**
 * The customer's signed tracking link («تابع عروضك بلا تسجيل»): `<site>/t/<token>`, sent on
 * WhatsApp after an admin opened a request for the customer (concierge item 1).
 *
 * Token = `<requestId as 32 hex>.<expiry, epoch seconds, base36>.<22-char MAC>`. STATELESS like
 * trader-link.ts / auth/otp/phone-proof.ts: the HMAC-SHA256 covers the request id and the expiry
 * under its own purpose prefix, so a trader reply token (same shape, different prefix) can never
 * open a customer page, and a token cannot be stretched or moved to another request. The server
 * reloads the request on every call and trusts nothing else from the token. It shows the page the
 * customer would see signed in, never the trader's contact: that needs an explicit action.
 *
 * Pure: no Nest/Prisma imports.
 */

const MAC_BYTES = 16;
const b64url = (b: Buffer) => b.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TOKEN_RE = /^([0-9a-f]{32})\.([0-9a-z]{1,10})\.([A-Za-z0-9_-]{22})$/;

function mac(requestHex: string, expSec: number, secret: string): Buffer {
  return createHmac('sha256', secret).update(`request-track-link:v1:${requestHex}:${expSec}`).digest().subarray(0, MAC_BYTES);
}

export function issueTrackLink(requestId: string, ttlMs: number, now = Date.now(), secret = getJwtSecret()): string {
  if (!UUID_RE.test(requestId)) throw new Error('Invalid request id');
  const hex = requestId.replace(/-/g, '').toLowerCase();
  const exp = Math.floor((now + ttlMs) / 1000);
  return `${hex}.${exp.toString(36)}.${b64url(mac(hex, exp, secret))}`;
}

export type TrackLinkCheck = { ok: true; requestId: string; expiresAt: Date } | { ok: false; reason: 'MALFORMED' | 'BAD_SIGNATURE' | 'EXPIRED' };

/** Verifies shape, signature (constant time) and expiry. Never throws. */
export function verifyTrackLink(token: unknown, now = Date.now(), secret = getJwtSecret()): TrackLinkCheck {
  if (typeof token !== 'string' || token.length > 80) return { ok: false, reason: 'MALFORMED' };
  const m = TOKEN_RE.exec(token);
  if (!m) return { ok: false, reason: 'MALFORMED' };
  const [, hex, expB36, given] = m;
  const exp = parseInt(expB36, 36);
  if (!Number.isFinite(exp)) return { ok: false, reason: 'MALFORMED' };
  const expected = Buffer.from(b64url(mac(hex, exp, secret)));
  const got = Buffer.from(given);
  if (expected.length !== got.length || !timingSafeEqual(expected, got)) return { ok: false, reason: 'BAD_SIGNATURE' };
  if (exp * 1000 <= now) return { ok: false, reason: 'EXPIRED' };
  const requestId = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  return { ok: true, requestId, expiresAt: new Date(exp * 1000) };
}

/** The page URL for a token (`base` = the public client site). */
export function trackLinkUrl(base: string, token: string): string {
  return `${base.replace(/\/+$/, '')}/t/${token}`;
}
