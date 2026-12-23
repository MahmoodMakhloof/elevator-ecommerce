import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Portal locales. Mirrors lib/i18n/types.ts without importing React code. */
type AppLocale = "ar" | "en";

/** BCP-47 tags used for formatting. Arabic uses Egyptian conventions. */
const INTL_LOCALE: Record<AppLocale, { number: string; date: string }> = {
  // v2 premium rule 6: one digit system everywhere — Latin 0–9 (also in Arabic).
  ar: { number: "ar-EG-u-nu-latn", date: "ar-EG-u-nu-latn" },
  en: { number: "en-EG", date: "en-GB" },
};

function toNumber(amount: number | string | null | undefined): number {
  const n = typeof amount === "string" ? Number(amount) : amount ?? 0;
  return Number.isFinite(n) ? (n as number) : 0;
}

/**
 * The currency money is shown in: the business country's (lib/portal-currency.ts
 * registers it once known). EGP is the Egypt country value and the fallback.
 */
let activeCurrency = "EGP";

export function setActiveCurrency(code: string) {
  if (/^[A-Z]{3}$/.test(code)) activeCurrency = code;
}

export function getActiveCurrency(): string {
  return activeCurrency;
}

/** ISO 4217 from a country commerce answer, or the fallback (EGP). */
export function currencyOfCommerce(commerce: { currency?: unknown } | null | undefined, fallback = "EGP"): string {
  const code = String(commerce?.currency ?? "").trim().toUpperCase();
  return /^[A-Z]{3}$/.test(code) ? code : fallback;
}

/**
 * Money in whole units of the business's currency (Egyptian pounds by default):
 * "75 ج.م" / "EGP 75", never "75.00" (owner request). Accepts Prisma Decimal strings.
 *
 * `locale` defaults to Arabic for backwards compatibility; components should
 * pass the active locale (or use <Money />).
 */
export function formatCurrency(
  amount: number | string | null | undefined,
  locale: AppLocale = "ar",
  currency: string = activeCurrency,
): string {
  return (
    new Intl.NumberFormat(INTL_LOCALE[locale].number, {
      style: "currency",
      currency,
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    })
      .format(toNumber(amount))
      // ICU writes «ج.م.» with a closing dot; the portal writes «ج.م». The direction mark after it stays.
      .replace(/\.\u200f/g, "\u200f")
  );
}

/**
 * v2 price layout parts: the number ("4,150", Latin digits) and the currency
 * label ("ج.م" / "EGP") so the number can be bold and the currency small and muted.
 */
export function currencyParts(
  amount: number | string | null | undefined,
  locale: AppLocale = "ar",
  currency: string = activeCurrency,
  decimals = 0,
): { number: string; currency: string } {
  const parts = new Intl.NumberFormat(INTL_LOCALE[locale].number, {
    style: "currency",
    currency,
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).formatToParts(toNumber(amount));
  const number = parts
    .filter((p) => p.type !== "currency" && p.type !== "literal")
    .map((p) => p.value)
    .join("");
  const cur = parts.find((p) => p.type === "currency")?.value.replace(/[\u200e\u200f.]+$/u, "") ?? currency;
  return { number, currency: cur };
}

/** Plain number with locale digits and grouping (counts, quantities). */
export function formatNumber(
  value: number | string | null | undefined,
  locale: AppLocale = "ar",
  options: Intl.NumberFormatOptions = { maximumFractionDigits: 0 },
): string {
  return new Intl.NumberFormat(INTL_LOCALE[locale].number, options).format(
    toNumber(value),
  );
}

export interface FormatDateOptions {
  locale?: AppLocale;
  /** Include hours and minutes. Default false. */
  withTime?: boolean;
}

/**
 * Locale-aware date ("16 سبتمبر 2026" / "16 Sept 2026"), optionally with time.
 * Returns "" for empty or invalid input so tables never show "Invalid Date".
 */
export function formatDate(
  input?: string | number | Date | null,
  { locale = "ar", withTime = false }: FormatDateOptions = {},
): string {
  if (input === null || input === undefined || input === "") return "";
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(INTL_LOCALE[locale].date, {
    dateStyle: "medium",
    ...(withTime ? { timeStyle: "short" } : {}),
  }).format(date);
}

/**
 * "من 5 دقايق" style relative time via Intl.RelativeTimeFormat. Falls back to
 * formatDate() for anything older than a week.
 */
export function formatRelativeTime(
  input?: string | number | Date | null,
  locale: AppLocale = "ar",
  now: Date = new Date(),
): string {
  if (input === null || input === undefined || input === "") return "";
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return "";
  const seconds = Math.round((date.getTime() - now.getTime()) / 1000);
  const abs = Math.abs(seconds);
  const rtf = new Intl.RelativeTimeFormat(INTL_LOCALE[locale].date, {
    numeric: "auto",
  });
  if (abs < 60) return rtf.format(0, "second");
  if (abs < 3600) return rtf.format(Math.round(seconds / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(seconds / 3600), "hour");
  if (abs < 7 * 86400) return rtf.format(Math.round(seconds / 86400), "day");
  return formatDate(date, { locale });
}

/**
 * A sentence with a request's code in it («… (TN-TH7VBV) — قارن العروض»): a line may break after the
 * hyphen and leave «TN-» alone at its end, so invisible joiners keep each code in one piece. For
 * running text only; a code shown to be copied stays as it is. Same as mobile/packages/core/src/codes.ts.
 */
export const keepCodes = (text: string): string =>
  text.replace(/\b[A-Z]{2,4}-(?=[A-Z0-9]{4,}\b)/g, (m) => `${m.slice(0, -1)}\u2060-\u2060`);
