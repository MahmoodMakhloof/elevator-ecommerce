import { randomBytes } from 'crypto';

/**
 * Pure rules for ready cart links (the WhatsApp bot hands a technician a link
 * that opens the storefront cart prefilled). The token is the row id itself:
 * 128 bits from a CSPRNG, so it cannot be guessed or enumerated, and a DB row
 * (rather than a signed payload) keeps the URL short and lets it expire.
 */

export const CART_SHARE_TTL_MS = 7 * 24 * 3_600_000;
export const CART_SHARE_MAX_LINES = 20;
export const CART_SHARE_MAX_QTY = 999;

/** 16 random bytes → 22 base64url characters. */
export const CART_SHARE_TOKEN_RE = /^[A-Za-z0-9_-]{22}$/;

/** v11 quote cart: BUY (default, «اشترِ من مونترا») or QUOTE («اطلب عروض أسعار»). */
export type CartShareMode = 'BUY' | 'QUOTE';

export interface CartShareLine {
  itemId: string;
  quantity: number;
  /** Only set for QUOTE lines (no mode = BUY, so older links and apps read the same). */
  mode?: 'QUOTE';
}

export function generateCartShareToken(): string {
  return randomBytes(16).toString('base64url');
}

export function isValidCartShareToken(token: unknown): token is string {
  return typeof token === 'string' && CART_SHARE_TOKEN_RE.test(token);
}

export function cartShareExpiry(now: Date): Date {
  return new Date(now.getTime() + CART_SHARE_TTL_MS);
}

export function isCartShareExpired(expiresAt: Date, now: Date): boolean {
  return expiresAt.getTime() <= now.getTime();
}

const ID_RE = /^[0-9A-Za-z-]{1,64}$/;

/**
 * Untrusted lines (from the model, or a stored row) → clean lines: valid ids
 * only, integer quantities clamped to [1, 999], duplicates merged, at most 20.
 */
export function normalizeCartShareLines(raw: unknown): CartShareLine[] {
  if (!Array.isArray(raw)) return [];
  const out = new Map<string, number>();
  const quote = new Set<string>();
  for (const r of raw) {
    if (!r || typeof r !== 'object') continue;
    const itemId = (r as any).itemId;
    if (typeof itemId !== 'string' || !ID_RE.test(itemId)) continue;
    const q = Number((r as any).quantity ?? (r as any).qty ?? 1);
    const qty = Number.isFinite(q) ? Math.min(CART_SHARE_MAX_QTY, Math.max(1, Math.floor(q))) : 1;
    if (!out.has(itemId) && out.size >= CART_SHARE_MAX_LINES) continue;
    out.set(itemId, Math.min(CART_SHARE_MAX_QTY, (out.get(itemId) ?? 0) + qty));
    if ((r as any).mode === 'QUOTE') quote.add(itemId);
  }
  return Array.from(out, ([itemId, quantity]) => (quote.has(itemId) ? { itemId, quantity, mode: 'QUOTE' as const } : { itemId, quantity }));
}

export function cartShareUrl(clientUrl: string, token: string): string {
  return `${clientUrl.replace(/\/+$/, '')}/cart/share/${token}`;
}
