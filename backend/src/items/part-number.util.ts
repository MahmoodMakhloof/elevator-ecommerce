import { Prisma } from '@prisma/client';
import { toAsciiDigits } from '../common/phone/international-phone';

/**
 * Part identity (Stage 3a, E3). A manufacturer part number is typed a dozen
 * ways ("KM-51 .. 0042", "km51 0042", "كم-٥١٠٠٤٢"); matching needs one canonical
 * form. The same normaliser runs on every write (Item.partSearchKey) and on
 * every lookup (POST /integration/catalog/match, the admin item search), so the
 * two sides can never drift apart.
 */

/** Longest part number we keep (matches the `mpn` column). */
export const MAX_PART_NUMBER_LENGTH = 100;
/** Shorter keys are noise ("A", "12"): they never match on their own. */
export const MIN_PART_KEY_LENGTH = 3;
const MAX_OEM_NUMBERS = 30;

/**
 * Uppercase, Arabic-Indic/Persian digits to ASCII, and everything that is not a
 * letter or a digit dropped (spaces, dashes of every kind, dots, slashes,
 * underscores, tatweel, zero-width marks). Letters of any script survive, so an
 * Arabic-lettered number still compares.
 */
export function normalizePartNumber(input: unknown): string {
  if (typeof input !== 'string') return '';
  return toAsciiDigits(input.normalize('NFKC'))
    .toUpperCase()
    // Tatweel is a letter to Unicode but only stretches a word.
    .replace(/\u0640/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

/** The cleaned OEM list: strings, trimmed, deduped by normalised key, capped. */
export function cleanOemPartNumbers(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of input) {
    if (typeof raw !== 'string') continue;
    const text = raw.trim().slice(0, MAX_PART_NUMBER_LENGTH);
    const key = normalizePartNumber(text);
    if (key.length < MIN_PART_KEY_LENGTH || seen.has(key)) continue;
    seen.add(key);
    out.push(text);
    if (out.length >= MAX_OEM_NUMBERS) break;
  }
  return out;
}

/**
 * "|KM510042|OEM77|": every key wrapped in delimiters so a LIKE '%|KEY|%' is an
 * exact match on one number (never a substring of a longer one).
 */
export function buildPartSearchKey(mpn: unknown, oemPartNumbers: unknown): string | null {
  const keys = new Set<string>();
  for (const value of [mpn, ...cleanOemPartNumbers(oemPartNumbers)]) {
    const key = normalizePartNumber(value);
    if (key.length >= MIN_PART_KEY_LENGTH) keys.add(key);
  }
  if (!keys.size) return null;
  return `|${[...keys].join('|')}|`.slice(0, 1000);
}

/** Does the stored key hold this exact (already normalised) number? */
export function partKeyContains(partSearchKey: string | null | undefined, key: string): boolean {
  return !!partSearchKey && key.length >= MIN_PART_KEY_LENGTH && partSearchKey.includes(`|${key}|`);
}

/** Prisma filter for "an item carrying this part number" (MPN or OEM), or null when the number is too short to trust. */
export function partNumberWhere(input: unknown): { partSearchKey: { contains: string } } | null {
  const key = normalizePartNumber(input);
  if (key.length < MIN_PART_KEY_LENGTH) return null;
  return { partSearchKey: { contains: `|${key}|` } };
}

/**
 * The three Item columns for a create/update, always written together so the
 * search key can never disagree with `mpn` / `oemPartNumbers`. An empty value
 * clears the field.
 */
export function partIdentityData(mpn: unknown, oemPartNumbers: unknown) {
  const cleanMpn = typeof mpn === 'string' ? mpn.trim().slice(0, MAX_PART_NUMBER_LENGTH) : '';
  const oems = cleanOemPartNumbers(oemPartNumbers);
  return {
    mpn: cleanMpn || null,
    oemPartNumbers: oems.length ? (oems as unknown as Prisma.InputJsonValue) : Prisma.DbNull,
    partSearchKey: buildPartSearchKey(cleanMpn, oems),
  };
}
