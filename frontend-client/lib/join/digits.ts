/**
 * Small, pure helpers for numbers people type on Egyptian phones: keyboards
 * there commonly produce Arabic-Indic (٠١٢…) or Persian (۰۱۲…) digits, and
 * people paste numbers with spaces, dashes and country codes.
 */

/** Arabic-Indic (U+0660–0669) and Persian (U+06F0–06F9) digits → Latin 0–9. */
export function toLatinDigits(value: string): string {
  return value.replace(/[٠-٩۰-۹]/g, (ch) => {
    const code = ch.charCodeAt(0);
    return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
  });
}

/** Egyptian mobile after normalising: 010 / 011 / 012 / 015 + 8 digits. */
export const EGYPT_MOBILE_RE = /^01[0125]\d{8}$/;

/**
 * Normalise a typed phone number: Latin digits, no spaces / dashes / dots /
 * brackets, and a leading +20 / 0020 / 20 country code replaced by 0.
 * Returns the cleaned string even when it is not a valid mobile — validate
 * the result with EGYPT_MOBILE_RE.
 */
export function normalizeEgyptianPhone(raw: string): string {
  let s = toLatinDigits(raw ?? "")
    .trim()
    .replace(/[\s ‎‏\-–—.()]/g, "");
  if (s.startsWith("+20")) s = "0" + s.slice(3);
  else if (s.startsWith("0020")) s = "0" + s.slice(4);
  else if (/^201[0125]\d{8}$/.test(s)) s = "0" + s.slice(2);
  // "+2010…"/"002010…" leave "0010…" when the person also typed the trunk 0.
  if (/^001[0125]\d{8}$/.test(s)) s = s.slice(1);
  return s;
}

export function isEgyptianMobile(raw: string): boolean {
  return EGYPT_MOBILE_RE.test(normalizeEgyptianPhone(raw));
}

/**
 * Parse an amount a person typed into a number: accepts Arabic/Persian
 * digits, the Arabic decimal separator (٫) and thousands separators (٬ or ,).
 * Returns null for an empty or non-numeric value; negatives are rejected.
 */
export function parseTypedNumber(raw: string): number | null {
  const s = toLatinDigits(raw ?? "")
    .trim()
    .replace(/[\s ٬,]/g, "")
    .replace(/٫/g, ".");
  if (s === "" || !/^\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}
