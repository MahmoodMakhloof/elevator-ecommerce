import { randomInt } from 'crypto';
import { chatIdFromE164, parsePhone } from '../common/phone/international-phone';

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

/**
 * Trims labels, rounds prices to the currency's minor units (3 for KWD, 0 for
 * IQD), drops empty/invalid rows. The first option may have an empty label.
 */
export function cleanOptions(raw: Array<{ label?: string; price: number }>, currencyDecimals = 2): OfferOption[] {
  const f = 10 ** currencyDecimals;
  return (raw ?? [])
    .map((o) => ({ label: String(o?.label ?? '').trim().slice(0, 80), price: Math.round(Number(o?.price) * f) / f }))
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

/**
 * The first usable phone among an account's fields, as E.164. Legacy rows hold
 * local Egyptian numbers ("010…"), hence Egypt as the default country.
 */
export function bestPhone(...phones: Array<string | null | undefined>): string | null {
  for (const p of phones) {
    const parsed = p ? parsePhone(p, 'EG') : null;
    if (parsed) return parsed.e164;
  }
  return null;
}

/** A WhatsApp chat id for whatever phone fields an account has, or null. */
export function chatIdFor(...phones: Array<string | null | undefined>): string | null {
  const e164 = bestPhone(...phones);
  return e164 ? chatIdFromE164(e164) : null;
}

/** WhatsApp messages wait for daytime in the recipient's country (push is the user's own setting). */
export const QUIET_START_HOUR = 22;
export const QUIET_END_HOUR = 8;

/** The hour (0–23) it is now in a time zone; UTC if the zone is unknown. */
export function localHour(timezone: string | null | undefined, now: Date): number {
  try {
    const h = new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: timezone || 'UTC' }).format(now);
    return Number(h) % 24;
  } catch {
    return now.getUTCHours();
  }
}

export function isQuietHours(timezone: string | null | undefined, now: Date): boolean {
  const h = localHour(timezone, now);
  return h >= QUIET_START_HOUR || h < QUIET_END_HOUR;
}
