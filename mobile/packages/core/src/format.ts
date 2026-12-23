/**
 * Display formatting. Numbers always use Latin digits — prices are read and
 * typed that way across the region, and the backend formats push texts the
 * same way (backend/src/i18n: numberLocale "en-US").
 */

import type { Locale } from './i18n/locales';
import type { TFunction } from './i18n/translate';
import { listSeparator } from './i18n/list';
import { directionOf } from './i18n/locales';

/** Minor units where they differ from 2 (used when the API gives no currencyDecimals). */
const CURRENCY_DECIMALS: Record<string, number> = {
  KWD: 3,
  BHD: 3,
  OMR: 3,
  JOD: 3,
  TND: 3,
  LYD: 3,
  IQD: 0,
};

/** Short Arabic currency names as shoppers write them (data, not UI copy: i18n-ignore-file). */
const CURRENCY_AR: Record<string, string> = {
  EGP: 'ج.م',
  SAR: 'ر.س',
  AED: 'د.إ',
  KWD: 'د.ك',
  BHD: 'د.ب',
  OMR: 'ر.ع',
  QAR: 'ر.ق',
  JOD: 'د.أ',
  IQD: 'د.ع',
  LYD: 'د.ل',
  TND: 'د.ت',
  DZD: 'د.ج',
  MAD: 'د.م',
  SDG: 'ج.س',
  YER: 'ر.ي',
  SYP: 'ل.س',
  LBP: 'ل.ل',
  MRU: 'أ.م',
  SOS: 'ش.ص',
  DJF: 'ف.ج',
  KMF: 'ف.ق',
  USD: '$',
  EUR: '€',
};

/** The calendar day here, «2026-12-24», for a date field: toISOString() still says yesterday until 2 am in Cairo. */
export function localDay(d: Date = new Date()): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

export function currencyDecimals(currency: string, decimals?: number | null): number {
  if (typeof decimals === 'number' && decimals >= 0) return decimals;
  return CURRENCY_DECIMALS[currency?.toUpperCase()] ?? 2;
}

export function currencyLabel(currency: string, locale: Locale): string {
  const code = (currency || '').toUpperCase();
  return locale === 'ar' ? CURRENCY_AR[code] ?? code : code;
}

/** Arabic-Indic / Persian digits → ASCII. Use on every numeric text input (OTP, prices). */
export function normalizeDigits(input: string): string {
  return input
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/٫/g, '.') // Arabic decimal separator
    .replace(/٬/g, ','); // Arabic thousands separator
}

function toNumber(value: number | string | null | undefined): number {
  const n = typeof value === 'string' ? Number(normalizeDigits(value)) : value ?? 0;
  return Number.isFinite(n) ? (n as number) : 0;
}

export function formatNumber(value: number | string | null | undefined, maxFractionDigits = 2, minFractionDigits = 0): string {
  const n = toNumber(value);
  try {
    return new Intl.NumberFormat('en-US', {
      minimumFractionDigits: minFractionDigits,
      maximumFractionDigits: Math.max(minFractionDigits, maxFractionDigits),
    }).format(n);
  } catch {
    return n.toFixed(minFractionDigits);
  }
}

/**
 * "12.500 د.ك", "85,000 ج.م", "SAR 1,250.50". Whole amounts drop the
 * decimals; fractional ones show the currency's full minor units.
 */
export function formatMoney(
  amount: number | string | null | undefined,
  currency: string,
  decimals: number | null | undefined,
  locale: Locale,
): string {
  const n = toNumber(amount);
  const d = currencyDecimals(currency, decimals);
  const isWhole = Math.abs(n - Math.round(n)) < Math.pow(10, -d) / 2;
  const number = formatNumber(n, d, isWhole ? 0 : d);
  const label = currencyLabel(currency, locale);
  return locale === 'ar' ? `${number} ${label}` : `${label} ${number}`;
}

/** formatMoney split for big-number layouts (v2: «4,150 ج.م» with a smaller currency). */
export function moneyParts(
  amount: number | string | null | undefined,
  currency: string,
  decimals: number | null | undefined,
  locale: Locale,
): { number: string; currency: string } {
  const n = toNumber(amount);
  const d = currencyDecimals(currency, decimals);
  const isWhole = Math.abs(n - Math.round(n)) < Math.pow(10, -d) / 2;
  return { number: formatNumber(n, d, isWhole ? 0 : d), currency: currencyLabel(currency, locale) };
}

/** Row with any of the naming conventions the API uses. */
export interface NamedRow {
  name?: string | null;
  nameAr?: string | null;
  nameEn?: string | null;
  translations?: Record<string, string | null | undefined> | null;
}

/**
 * The best name for `locale`: translations[locale] → nameAr/nameEn → name,
 * so a later language works as soon as the backend fills `translations`.
 */
export function localizedName(row: NamedRow | null | undefined, locale: Locale): string {
  if (!row) return '';
  const translated = row.translations?.[locale];
  if (translated) return translated;
  if (locale === 'ar') return row.nameAr || row.name || row.nameEn || '';
  return row.nameEn || row.name || row.nameAr || '';
}

export interface PlaceLike {
  city?: string | null;
  region?: NamedRow | null;
  country?: NamedRow | null;
}

/** Common Latin city / governorate spellings the API may hold as free text, mapped for Arabic screens. */
const CITY_AR: Record<string, string> = {
  cairo: 'القاهرة', giza: 'الجيزة', alexandria: 'الإسكندرية', 'new cairo': 'القاهرة الجديدة', 'nasr city': 'مدينة نصر',
  maadi: 'المعادي', heliopolis: 'مصر الجديدة', '6th of october': 'السادس من أكتوبر', 'sheikh zayed': 'الشيخ زايد',
  '10th of ramadan': 'العاشر من رمضان', 'obour': 'العبور', shubra: 'شبرا', helwan: 'حلوان', mansoura: 'المنصورة',
  tanta: 'طنطا', zagazig: 'الزقازيق', ismailia: 'الإسماعيلية', suez: 'السويس', 'port said': 'بورسعيد', damietta: 'دمياط',
  fayoum: 'الفيوم', faiyum: 'الفيوم', 'beni suef': 'بني سويف', minya: 'المنيا', asyut: 'أسيوط', assiut: 'أسيوط', sohag: 'سوهاج',
  qena: 'قنا', luxor: 'الأقصر', aswan: 'أسوان', hurghada: 'الغردقة', 'sharm el sheikh': 'شرم الشيخ', damanhur: 'دمنهور',
  'kafr el sheikh': 'كفر الشيخ', benha: 'بنها', shibin: 'شبين الكوم', menoufia: 'المنوفية', gharbia: 'الغربية', dakahlia: 'الدقهلية',
  sharqia: 'الشرقية', qalyubia: 'القليوبية', beheira: 'البحيرة', riyadh: 'الرياض', jeddah: 'جدة', dubai: 'دبي', 'abu dhabi': 'أبوظبي',
  kuwait: 'الكويت', doha: 'الدوحة', amman: 'عمّان', baghdad: 'بغداد',
};

/**
 * A free-text city shown in the user's language: a known Latin spelling («Cairo») becomes «القاهرة» on Arabic
 * screens; anything unknown (or already Arabic, or an English screen) is returned unchanged. Never alters data.
 */
export function localizeCity(city: string | null | undefined, locale: Locale): string {
  const raw = (city ?? '').trim();
  if (!raw || locale !== 'ar' || /[\u0600-\u06FF]/.test(raw)) return raw;
  return CITY_AR[raw.toLowerCase().replace(/[-_]+/g, ' ').replace(/\s+/g, ' ')] ?? raw;
}

/** "منوف، المنوفية، مصر" — duplicates (city == region) removed. */
export function placeLabel(place: PlaceLike | null | undefined, locale: Locale): string {
  if (!place) return '';
  const parts = [localizeCity(place.city, locale), localizedName(place.region, locale), localizedName(place.country, locale)].filter(
    (p): p is string => !!p,
  );
  const unique = parts.filter((v, i) => parts.indexOf(v) === i);
  return unique.join(listSeparator(locale));
}

/**
 * @deprecated docs/DESIGN_PREMIUM.md rule 8 bans emoji, so flag glyphs are gone:
 * show the country name instead. Always returns ''. Kept so stray callers compile.
 */
export function flag(_code: string | null | undefined): string {
  return '';
}

/** "منذ 5 دقائق" / "in 2 days", using the common.time catalog. */
export function relativeTime(date: string | number | Date, t: TFunction, now: Date = new Date()): string {
  const ts = date instanceof Date ? date.getTime() : new Date(date).getTime();
  if (!Number.isFinite(ts)) return '';
  const diffSec = Math.round((now.getTime() - ts) / 1000);
  const future = diffSec < 0;
  const abs = Math.abs(diffSec);
  if (abs < 45) return t('common.time.justNow');
  const minutes = Math.round(abs / 60);
  if (minutes < 60) return t(future ? 'common.time.inMinutes' : 'common.time.minutesAgo', { count: minutes });
  const hours = Math.round(minutes / 60);
  if (hours < 24) return t(future ? 'common.time.inHours' : 'common.time.hoursAgo', { count: hours });
  const days = Math.round(hours / 24);
  return t(future ? 'common.time.inDays' : 'common.time.daysAgo', { count: days });
}

/** Calendar date with Latin digits: "29 نوفمبر 2026" / "Nov 29, 2026". */
export function formatDate(date: string | number | Date, locale: Locale, withTime = false): string {
  const d = date instanceof Date ? date : new Date(date);
  if (!Number.isFinite(d.getTime())) return '';
  try {
    return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-u-nu-latn' : locale, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      ...(withTime ? { hour: 'numeric', minute: '2-digit' } : {}),
    }).format(d);
  } catch {
    return d.toISOString().slice(0, withTime ? 16 : 10).replace('T', ' ');
  }
}

/** E.164 for display, kept left-to-right inside RTL text. */
export function formatPhone(e164: string | null | undefined): string {
  if (!e164) return '';
  return `⁦${e164}⁩`;
}

/**
 * A line that may start with a number or a Latin code («MO-20431 · منذ ساعة», «KAS كارت»): the
 * text engine takes a line's direction from its first letter, so an invisible mark at the start
 * keeps the parts in the screen's reading order. Same text for screen readers.
 */
export function inReadingOrder(text: string, locale: Locale): string {
  return text && directionOf(locale) === 'rtl' ? `\u200F${text}` : text;
}

/**
 * Small counters (floor numbers, «3 عروض» badges). docs/DESIGN_PREMIUM.md rule 6:
 * one digit system everywhere, Latin 0–9 in both languages, so this now returns
 * the value as-is. Kept so existing callers stay valid.
 */
export function localDigits(value: number | string, _locale: Locale): string {
  return String(value);
}
