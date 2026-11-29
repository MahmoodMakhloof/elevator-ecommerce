import { ar, MessageKey } from './messages/ar';
import { en } from './messages/en';

/**
 * Server-side messages (push, in-app notifications, WhatsApp template
 * parameters) in the recipient's language.
 *
 * Adding a language: a messages/<code>.ts file (missing keys fall back to
 * Arabic), one entry below, and the same WhatsApp templates approved in that
 * language in WhatsApp Manager. Nothing else changes.
 */
interface LocaleDef {
  messages: Partial<Record<MessageKey, string>>;
  dir: 'rtl' | 'ltr';
  /** Language code the WhatsApp templates were approved in. */
  whatsapp: string;
  /** Number formatting (Latin digits everywhere: prices are read and typed in them across the region). */
  numberLocale: string;
}

export const LOCALES: Record<string, LocaleDef> = {
  ar: { messages: ar, dir: 'rtl', whatsapp: 'ar', numberLocale: 'en-US' },
  en: { messages: en, dir: 'ltr', whatsapp: 'en', numberLocale: 'en-US' },
};

export const DEFAULT_LOCALE = 'ar';
export const SUPPORTED_LOCALES = Object.keys(LOCALES);

/** "en-US" → "en"; unknown → Arabic. */
export function normalizeLocale(input: string | null | undefined): string {
  const base = String(input ?? '').trim().toLowerCase().split(/[-_]/)[0];
  return LOCALES[base] ? base : DEFAULT_LOCALE;
}

/** Picks the first supported language from an Accept-Language header. */
export function localeFromHeader(header: string | string[] | undefined): string | null {
  const v = Array.isArray(header) ? header[0] : header;
  if (!v) return null;
  for (const part of v.split(',')) {
    const base = part.split(';')[0].trim().toLowerCase().split(/[-_]/)[0];
    if (LOCALES[base]) return base;
  }
  return null;
}

export function t(locale: string | null | undefined, key: MessageKey, params: Record<string, string | number> = {}): string {
  const def = LOCALES[normalizeLocale(locale)];
  const template = def.messages[key] ?? ar[key];
  return template.replace(/\{(\w+)\}/g, (_, k: string) => (params[k] !== undefined ? String(params[k]) : `{${k}}`));
}

export function whatsappLang(locale: string | null | undefined): string {
  return LOCALES[normalizeLocale(locale)].whatsapp;
}

/** 85000 EGP → "85,000 EGP"; 12.5 KWD → "12.5 KWD" (never more digits than the currency has). */
export function formatMoney(amount: number, currency: string, decimals: number, locale?: string | null): string {
  const def = LOCALES[normalizeLocale(locale)];
  const n = new Intl.NumberFormat(def.numberLocale, {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  }).format(amount);
  return `${n} ${currency}`;
}

/** The name to show for a country/region/category row in a language. */
export function localizedName(
  row: { nameAr?: string | null; nameEn?: string | null; name?: string | null; translations?: unknown },
  locale: string | null | undefined,
): string {
  const l = normalizeLocale(locale);
  const tr = (row.translations ?? {}) as Record<string, string | { name?: string }>;
  const fromTr = tr[l];
  if (typeof fromTr === 'string' && fromTr) return fromTr;
  if (fromTr && typeof fromTr === 'object' && fromTr.name) return fromTr.name;
  if (l === 'ar') return row.nameAr || row.nameEn || row.name || '';
  return row.nameEn || row.name || row.nameAr || '';
}

export type { MessageKey };
