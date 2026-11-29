import { randomInt } from 'crypto';
import { normaliseEgyptianMobile, EGYPTIAN_MOBILE } from '../partner-applications/phone.util';
import { chatIdForEgyptianMobile } from '../auth/phone-otp.util';

/** How long a request accepts offers. */
export const REQUEST_TTL_MS = 3 * 24 * 3_600_000;
/** Default validity of an offer when the trader sets none (prices move daily). */
export const OFFER_DEFAULT_TTL_MS = 24 * 3_600_000;
export const OFFER_MAX_TTL_MS = 7 * 24 * 3_600_000;
/** A trader who did not open a pushed request gets it on WhatsApp after this. */
export const WHATSAPP_FALLBACK_MS = 20 * 60_000;
/** One reminder for traders who opened a request but neither offered nor declined. */
export const TRADER_REMINDER_MS = 3 * 3_600_000;
/** Customers without the app hear about new offers at most this often on WhatsApp. */
export const CUSTOMER_WHATSAPP_BATCH_MS = 30 * 60_000;
/** Admin is told about a request still without offers after this. */
export const STALE_REQUEST_MS = 2 * 3_600_000;
/** "Did you buy from X? Rate them" this long after the contact was revealed. */
export const REVIEW_REQUEST_DELAY_MS = 3 * 24 * 3_600_000;

export const MAX_IMAGES = 6;
export const MAX_OPTIONS = 5;

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** PR-XXXXXX, unambiguous characters (no 0/O, 1/I). */
export function newRequestReference(): string {
  let s = '';
  for (let i = 0; i < 6; i++) s += ALPHABET[randomInt(ALPHABET.length)];
  return `PR-${s}`;
}

export interface OfferOption {
  label: string;
  price: number;
}

/** Trims labels, drops empty/invalid rows; the first option may have an empty label. */
export function cleanOptions(raw: Array<{ label?: string; price: number }>): OfferOption[] {
  return (raw ?? [])
    .map((o) => ({ label: String(o?.label ?? '').trim().slice(0, 80), price: Math.round(Number(o?.price) * 100) / 100 }))
    .filter((o) => Number.isFinite(o.price) && o.price > 0)
    .slice(0, MAX_OPTIONS);
}

export function minPrice(options: OfferOption[]): number {
  return options.reduce((m, o) => Math.min(m, o.price), Number.POSITIVE_INFINITY);
}

/** Offer validity: the trader's choice clamped to (now, now + 7 days], default 24h. */
export function offerValidUntil(requested: Date | string | undefined, now: Date): Date {
  const max = now.getTime() + OFFER_MAX_TTL_MS;
  if (!requested) return new Date(now.getTime() + OFFER_DEFAULT_TTL_MS);
  const t = new Date(requested).getTime();
  if (!Number.isFinite(t) || t <= now.getTime()) return new Date(now.getTime() + OFFER_DEFAULT_TTL_MS);
  return new Date(Math.min(t, max));
}

/** A WhatsApp chat id for whatever phone fields an account has, or null. */
export function chatIdFor(...phones: Array<string | null | undefined>): string | null {
  for (const p of phones) {
    if (!p) continue;
    const digits = String(p).replace(/\D/g, '');
    // Already international (e.g. TraderProfile.whatsappPhone = 2010xxxxxxxx).
    if (/^20(1[0125]\d{8})$/.test(digits)) return `${digits}@c.us`;
    const local = normaliseEgyptianMobile(String(p));
    if (typeof local === 'string' && EGYPTIAN_MOBILE.test(local)) return chatIdForEgyptianMobile(local);
  }
  return null;
}

/** A dialable local number for the "contact" button. */
export function displayPhone(...phones: Array<string | null | undefined>): string | null {
  for (const p of phones) {
    if (!p) continue;
    const digits = String(p).replace(/\D/g, '');
    if (/^201[0125]\d{8}$/.test(digits)) return `0${digits.slice(2)}`;
    const local = normaliseEgyptianMobile(String(p));
    if (typeof local === 'string' && EGYPTIAN_MOBILE.test(local)) return local;
  }
  return null;
}
