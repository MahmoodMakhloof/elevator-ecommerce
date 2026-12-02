/**
 * Language metadata. Adding a language = a catalog file per namespace (core
 * `common/<code>.ts` + each app's `i18n/<code>/*`) registered in the app's
 * i18n/index.ts. Direction comes from RTL_LANGUAGES, so nothing else changes.
 */

export type Locale = string;
export type Direction = 'rtl' | 'ltr';

export const DEFAULT_LOCALE: Locale = 'ar';

const RTL_LANGUAGES = new Set(['ar', 'fa', 'he', 'ur', 'ckb', 'ku', 'ps', 'sd', 'yi']);

/** Native names for the language picker (shown in their own script: i18n-ignore-file); unknown codes fall back to the code. */
const NATIVE_NAMES: Record<string, string> = {
  ar: 'العربية',
  en: 'English',
  fr: 'Français',
  tr: 'Türkçe',
  ur: 'اردو',
  fa: 'فارسی',
  ku: 'Kurdî',
};

export function directionOf(locale: Locale): Direction {
  return RTL_LANGUAGES.has(baseLanguage(locale)) ? 'rtl' : 'ltr';
}

export function nativeName(locale: Locale): string {
  return NATIVE_NAMES[locale] ?? locale;
}

/** "ar-EG" / "en_US" → "ar" / "en". */
export function baseLanguage(tag: string | null | undefined): string {
  return String(tag ?? '').trim().toLowerCase().split(/[-_]/)[0] ?? '';
}

/** The first supported language of `candidates`, else the default. */
export function pickLocale(candidates: Array<string | null | undefined>, supported: Locale[]): Locale {
  for (const c of candidates) {
    const base = baseLanguage(c);
    if (base && supported.includes(base)) return base;
  }
  return supported.includes(DEFAULT_LOCALE) ? DEFAULT_LOCALE : supported[0] ?? DEFAULT_LOCALE;
}
