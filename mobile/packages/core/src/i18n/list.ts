/**
 * Language-aware list punctuation: Arabic uses «، », English ", ".
 * Use for addresses, spec values and composed accessibility labels instead of
 * a hard-coded separator (which would show an Arabic comma in English).
 */

import { getLocale } from './I18nProvider';
import type { Locale } from './locales';

const ARABIC_SCRIPT = new Set(['ar', 'fa', 'ur']);

export function listSeparator(locale: Locale | string = getLocale()): string {
  return ARABIC_SCRIPT.has(String(locale).split('-')[0]) ? '، ' : ', '; // i18n-ignore: punctuation data
}

/** Joins the non-empty parts with the locale's separator. */
export function joinList(parts: Array<string | number | null | undefined | false>, locale?: Locale | string): string {
  return parts
    .filter((p): p is string | number => p !== null && p !== undefined && p !== false && p !== '')
    .map(String)
    .join(listSeparator(locale));
}
