import { ARAB_COUNTRIES, CountrySeed } from '../../geo/countries.data';

/**
 * International phone numbers, stored as E.164 ("+201012345678").
 *
 * Arab numbers are checked against their country's mobile pattern; numbers from
 * anywhere else (an Egyptian working in Germany) are accepted when they look
 * like E.164 (8–15 digits). A phone says nothing about where a request is for:
 * that is chosen on the request.
 */

export interface ParsedPhone {
  e164: string;
  /** ISO country of the number when it is an Arab number, else null. */
  countryCode: string | null;
  /** National significant number (no trunk 0). */
  national: string;
}

const BY_DIAL = [...ARAB_COUNTRIES].sort((a, b) => b.dialCode.length - a.dialCode.length);
const BY_CODE = new Map(ARAB_COUNTRIES.map((c) => [c.code, c]));
const PATTERNS = new Map(ARAB_COUNTRIES.map((c) => [c.code, new RegExp(c.mobilePattern)]));

/**
 * Applies the admin's per-country mobile pattern (geo_countries.mobilePattern,
 * see geo/commerce.ts). GeoService calls this whenever it reloads countries,
 * so every parsePhone() — DTO validators included — follows the country
 * config. A null/invalid pattern restores the code default.
 */
export function setCountryMobilePattern(code: string, pattern: string | null | undefined): void {
  const upper = code.toUpperCase();
  const seed = BY_CODE.get(upper);
  if (!seed) return;
  let re: RegExp | null = null;
  if (pattern) {
    try {
      re = new RegExp(pattern);
    } catch {
      re = null;
    }
  }
  PATTERNS.set(upper, re ?? new RegExp(seed.mobilePattern));
}

/** Arabic-Indic and Persian digits → ASCII. */
export function toAsciiDigits(s: string): string {
  return s
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

function matchCountry(country: CountrySeed, rest: string): ParsedPhone | null {
  const national = rest.replace(/^0+/, '');
  if (!PATTERNS.get(country.code)!.test(national)) return null;
  return { e164: `+${country.dialCode}${national}`, countryCode: country.code, national };
}

function international(digits: string): ParsedPhone | null {
  for (const c of BY_DIAL) {
    if (digits.startsWith(c.dialCode)) {
      const hit = matchCountry(c, digits.slice(c.dialCode.length));
      if (hit) return hit;
      // A known Arab dial code with a non-mobile number: refuse rather than guess.
      return null;
    }
  }
  if (/^[1-9]\d{7,14}$/.test(digits)) return { e164: `+${digits}`, countryCode: null, national: digits };
  return null;
}

/**
 * Parses what a person typed. `defaultCountry` (ISO2) applies to local numbers
 * ("01012345678" with EG, "0512345678" with SA). Returns null when invalid.
 */
export function parsePhone(input: unknown, defaultCountry = 'EG'): ParsedPhone | null {
  if (typeof input !== 'string' && typeof input !== 'number') return null;
  const raw = toAsciiDigits(String(input)).trim();
  if (!raw) return null;
  const plus = raw.startsWith('+');
  const digits = raw.replace(/\D/g, '');
  if (!digits || digits.length > 16) return null;

  if (plus) return international(digits);
  if (digits.startsWith('00')) return international(digits.slice(2));

  const home = BY_CODE.get(defaultCountry.toUpperCase());
  if (home) {
    const local = matchCountry(home, digits);
    if (local) return local;
  }
  // "201012345678" / "966512345678" typed without the plus.
  if (!digits.startsWith('0')) return international(digits);
  return null;
}

export function isE164(s: unknown): s is string {
  return typeof s === 'string' && /^\+[1-9]\d{7,14}$/.test(s);
}

/** "+201012345678" → "201012345678@c.us" (the chat id format used across Montra). */
export function chatIdFromE164(e164: string): string {
  return `${e164.replace(/^\+/, '')}@c.us`;
}

/** wa.me link for a phone. */
export function waLink(e164: string): string {
  return `https://wa.me/${e164.replace(/^\+/, '')}`;
}
