/**
 * Small pure helpers shared by the trader screens. No React here so they stay
 * easy to reason about (and to unit-test once jest runs in CI).
 */

import { normalizeDigits, type Money } from '@montra/core';

/** Decimal strings / numbers from the API → number (0 when missing or invalid). */
export function toAmount(value: Money | null | undefined): number {
  const n = typeof value === 'string' ? Number(value) : value ?? 0;
  return Number.isFinite(n) ? (n as number) : 0;
}

/**
 * Loose Arabic-aware search key (the letters below are data: i18n-ignore-file): case, Arabic-Indic digits and the alef / yaa
 * / taa-marbuta spellings people mix when typing part names.
 */
export function searchKey(value: string | null | undefined): string {
  return normalizeDigits(value ?? '')
    .toLowerCase()
    .replace(/[إأآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[ً-ْ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** True when every word of `query` appears in one of the haystack strings. */
export function matchesQuery(query: string, ...haystack: Array<string | null | undefined>): boolean {
  const q = searchKey(query);
  if (!q) return true;
  const text = searchKey(haystack.filter(Boolean).join(' '));
  return q.split(' ').every((word) => text.includes(word));
}

/** Item names: the active language first, the other as fallback. */
export function itemName(item: { name?: string | null; nameAr?: string | null } | null | undefined, locale: string): string {
  if (!item) return '';
  const ar = item.nameAr?.trim();
  const en = item.name?.trim();
  return (locale === 'ar' ? ar || en : en || ar) ?? '';
}

/** First image of an API `images` JSON (array of paths, a string, or null). */
export function firstImage(images: unknown): string | null {
  if (Array.isArray(images)) return typeof images[0] === 'string' ? images[0] : null;
  if (typeof images === 'string' && images) return images;
  return null;
}

/**
 * Parses a typed price: digits normalised, comma decimal accepted. Returns
 * NaN for anything that is not a plain non-negative number.
 */
export function parseDecimal(input: string): number {
  const s = normalizeDigits(input).replace(/,/g, '.').trim();
  if (!/^\d+(\.\d+)?$/.test(s) && !/^\d+\.$/.test(s)) return NaN;
  return Number(s);
}

/** Whole number in [0, max], or NaN. */
export function parseWhole(input: string, max = Number.MAX_SAFE_INTEGER): number {
  const s = normalizeDigits(input).trim();
  if (!/^\d+$/.test(s)) return NaN;
  const n = Number(s);
  return n <= max ? n : NaN;
}

/** Keeps only what a price field may contain (digits and one separator). */
export function sanitizeDecimalInput(input: string, decimals: number): string {
  let s = normalizeDigits(input).replace(/,/g, '.').replace(/[^\d.]/g, '');
  const dot = s.indexOf('.');
  if (dot >= 0) {
    if (decimals <= 0) return s.slice(0, dot);
    s = s.slice(0, dot + 1) + s.slice(dot + 1).replace(/\./g, '').slice(0, decimals);
  }
  return s;
}

export function sanitizeWholeInput(input: string): string {
  return normalizeDigits(input).replace(/\D/g, '');
}

/** Digits of a phone for wa.me links ("+20 10…" → "2010…"). */
export function phoneDigits(phone: string | null | undefined): string {
  return (phone ?? '').replace(/\D/g, '');
}
