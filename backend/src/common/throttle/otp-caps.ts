/**
 * Daily caps on WhatsApp OTP codes: every code is a paid WhatsApp
 * authentication message, so a script cycling through numbers (or hammering
 * one) must not be able to run up the bill.
 *
 *  - per phone: OTP_MAX_PER_PHONE_PER_DAY codes in a rolling 24 h (default 10;
 *    the hourly limit of 5 in phone-otp.util.ts still applies);
 *  - global:   OTP_MAX_GLOBAL_PER_DAY codes in a rolling 24 h across all
 *    numbers (default 5000). Hitting it pauses phone sign-in for everyone and
 *    is logged as an error so someone looks at it.
 *  - per IP:   OTP_MAX_PER_IP_PER_DAY code requests from one client address in a
 *    rolling 24 h (default 30), delivered or not: one script cannot cycle
 *    through numbers from one address;
 *  - per destination country: OTP_MAX_PER_COUNTRY_PER_DAY (default 2000) and
 *    per-country overrides in OTP_COUNTRY_CAPS ("EG:5000,SA:800"); codes to
 *    countries outside OTP_ALLOWED_COUNTRIES (default: the Arab countries Montra
 *    serves, geo/countries.data.ts; "*" = any) are refused.
 * 0 disables a cap.
 *
 * Security audit 2026-12-07: the global and country caps count only codes that
 * were actually DELIVERED (a failed send costs nothing, and counting it let a
 * script of bad numbers pause sign-in for everyone), and they never stop a
 * number that already signs in to an account (loginPhone) — they exist to stop
 * new-number abuse, not to lock real users out.
 */

import { ARAB_COUNTRIES } from '../../geo/countries.data';

export interface OtpCaps {
  perPhonePerDay: number;
  globalPerDay: number;
  perIpPerDay: number;
  perCountryPerDay: number;
  /** ISO code → daily cap, overriding perCountryPerDay. */
  countryCaps: Record<string, number>;
  /** ISO codes codes may be sent to; null = any country. */
  allowedCountries: ReadonlySet<string> | null;
}

const int = (v: string | undefined, def: number) => {
  const n = parseInt(String(v ?? ''), 10);
  return Number.isFinite(n) && n >= 0 ? n : def;
};

/** The countries the platform serves (the apps' CountryPicker list): the default allow-list. */
export const DEFAULT_OTP_COUNTRIES: readonly string[] = ARAB_COUNTRIES.map((c) => c.code);

function parseCountryCaps(raw: string | undefined): Record<string, number> {
  const out: Record<string, number> = {};
  for (const part of String(raw ?? '').split(',')) {
    const m = /^\s*([A-Za-z]{2})\s*:\s*(\d+)\s*$/.exec(part);
    if (m) out[m[1].toUpperCase()] = parseInt(m[2], 10);
  }
  return out;
}

function parseAllowed(raw: string | undefined): ReadonlySet<string> | null {
  const v = String(raw ?? '').trim();
  if (v === '*') return null;
  const codes = v
    .split(',')
    .map((c) => c.trim().toUpperCase())
    .filter((c) => /^[A-Z]{2}$/.test(c));
  return new Set(codes.length ? codes : DEFAULT_OTP_COUNTRIES);
}

export function otpCaps(env: NodeJS.ProcessEnv = process.env): OtpCaps {
  return {
    perPhonePerDay: int(env.OTP_MAX_PER_PHONE_PER_DAY, 10),
    globalPerDay: int(env.OTP_MAX_GLOBAL_PER_DAY, 5000),
    perIpPerDay: int(env.OTP_MAX_PER_IP_PER_DAY, 30),
    perCountryPerDay: int(env.OTP_MAX_PER_COUNTRY_PER_DAY, 2000),
    countryCaps: parseCountryCaps(env.OTP_COUNTRY_CAPS),
    allowedCountries: parseAllowed(env.OTP_ALLOWED_COUNTRIES),
  };
}

/** Daily cap for one destination country (0 = no cap). */
export function countryCap(caps: OtpCaps, country: string | null): number {
  if (!country) return caps.perCountryPerDay;
  return caps.countryCaps[country] ?? caps.perCountryPerDay;
}

/** Dial codes of the countries we know, longest first (so "+212…" is Morocco, not Egypt "+20"). */
const DIAL_CODES = [...ARAB_COUNTRIES]
  .map((c) => ({ code: c.code, dial: c.dialCode }))
  .sort((a, b) => b.dial.length - a.dial.length);

/** ISO country of an E.164 number among the countries we know, or null. */
export function phoneCountry(phone: string): string | null {
  const digits = String(phone ?? '').replace(/^\+/, '');
  if (!/^\d{6,15}$/.test(digits)) return null;
  return DIAL_CODES.find((d) => digits.startsWith(d.dial))?.code ?? null;
}

/** Whether codes may be sent to this destination country (null = unknown country). */
export function countryAllowed(caps: OtpCaps, country: string | null): boolean {
  if (!caps.allowedCountries) return true;
  return !!country && caps.allowedCountries.has(country);
}

export type OtpCapHit = 'PHONE' | 'IP' | 'COUNTRY' | 'GLOBAL' | null;

export interface OtpSentCounts {
  /** Codes requested for this number (any outcome). */
  phone: number;
  /** Codes requested from this client address (any outcome); 0 when unknown. */
  ip?: number;
  /** Codes DELIVERED to this destination country (0 for a known number). */
  country?: number;
  /** Codes DELIVERED overall (0 for a known number). */
  global: number;
}

/**
 * Which cap one more code would exceed, given the last 24 h. `known` = the
 * number already signs in to an account: the global and country caps (abuse of
 * new numbers) do not apply to it.
 */
export function otpCapHit(sent: OtpSentCounts, caps: Pick<OtpCaps, 'perPhonePerDay' | 'globalPerDay'> & Partial<OtpCaps>, opts: { known?: boolean; country?: string | null } = {}): OtpCapHit {
  if (caps.perPhonePerDay > 0 && sent.phone >= caps.perPhonePerDay) return 'PHONE';
  if ((caps.perIpPerDay ?? 0) > 0 && (sent.ip ?? 0) >= (caps.perIpPerDay ?? 0)) return 'IP';
  if (opts.known) return null;
  const perCountry = caps.countryCaps ? countryCap(caps as OtpCaps, opts.country ?? null) : 0;
  if (perCountry > 0 && (sent.country ?? 0) >= perCountry) return 'COUNTRY';
  if (caps.globalPerDay > 0 && sent.global >= caps.globalPerDay) return 'GLOBAL';
  return null;
}
