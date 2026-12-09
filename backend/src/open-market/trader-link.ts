import { createHash, createHmac, timingSafeEqual } from 'crypto';
import { getJwtSecret } from '../common/config/jwt.config';

/**
 * The trader's signed reply link («رد بلا تسجيل»): `<site>/r/<token>`.
 *
 * Token = `<dispatchId as 32 hex>.<expiry, epoch seconds, base36>.<22-char MAC>`.
 * It is STATELESS (like auth/otp/phone-proof.ts): the HMAC-SHA256 covers the dispatch id and
 * the expiry under a purpose prefix, so a token cannot be reused for another dispatch, forged,
 * or stretched. A dispatch is exactly one (requestId, traderId) pair (unique row), so the link
 * is bound to one trader and one request; the server reloads the row on every call and never
 * trusts anything else from the token. Revocation needs no table either: the link dies when the
 * request leaves OPEN/expires, when the reply budget is spent (counted in `trader_link_uses`,
 * the audit table) or when the trader is muted/disabled. Short enough to be a WhatsApp button
 * suffix (about 70 characters).
 *
 * Pure: no Nest/Prisma imports.
 */

const MAC_BYTES = 16;
const b64url = (b: Buffer) => b.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TOKEN_RE = /^([0-9a-f]{32})\.([0-9a-z]{1,10})\.([A-Za-z0-9_-]{22})$/;

function mac(dispatchHex: string, expSec: number, secret: string): Buffer {
  return createHmac('sha256', secret).update(`trader-reply-link:v1:${dispatchHex}:${expSec}`).digest().subarray(0, MAC_BYTES);
}

/** Issues the token for one dispatch; `ttlMs` comes from the `market.traderLinkTtlHours` setting. */
export function issueTraderLink(dispatchId: string, ttlMs: number, now = Date.now(), secret = getJwtSecret()): string {
  if (!UUID_RE.test(dispatchId)) throw new Error('Invalid dispatch id');
  const hex = dispatchId.replace(/-/g, '').toLowerCase();
  const exp = Math.floor((now + ttlMs) / 1000);
  return `${hex}.${exp.toString(36)}.${b64url(mac(hex, exp, secret))}`;
}

export type TraderLinkCheck = { ok: true; dispatchId: string; expiresAt: Date } | { ok: false; reason: 'MALFORMED' | 'BAD_SIGNATURE' | 'EXPIRED' };

/** Verifies shape, signature (constant time) and expiry. Never throws. */
export function verifyTraderLink(token: unknown, now = Date.now(), secret = getJwtSecret()): TraderLinkCheck {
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
  const dispatchId = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  return { ok: true, dispatchId, expiresAt: new Date(exp * 1000) };
}

/** First 16 hex chars of SHA-256(secret-salted ip): enough to count/correlate, not to identify. */
export function hashIp(ip: string | undefined | null, secret = getJwtSecret()): string | null {
  const v = (ip ?? '').trim();
  if (!v) return null;
  return createHash('sha256').update(`trader-link-ip:${secret}:${v}`).digest('hex').slice(0, 32);
}

/** The page URL for a token (`base` = the public client site, no trailing slash needed). */
export function traderLinkUrl(base: string, token: string): string {
  return `${base.replace(/\/+$/, '')}/r/${token}`;
}

/** The audit action words (the DENIED_* ones record refused attempts). */
export const LINK_ACTIONS = ['VIEW', 'OFFER', 'EDIT', 'DECLINE', 'DENIED_EXPIRED', 'DENIED_CLOSED', 'DENIED_USED', 'DENIED_QUOTA', 'DENIED_OTHER'] as const;
export type LinkAction = (typeof LINK_ACTIONS)[number];
