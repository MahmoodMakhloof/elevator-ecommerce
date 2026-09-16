import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Portal locales. Mirrors lib/i18n/types.ts without importing React code. */
type AppLocale = "ar" | "en";

/** BCP-47 tags used for formatting. Arabic uses Egyptian conventions. */
const INTL_LOCALE: Record<AppLocale, { number: string; date: string }> = {
  ar: { number: "ar-EG", date: "ar-EG" },
  en: { number: "en-EG", date: "en-GB" },
};

function toNumber(amount: number | string | null | undefined): number {
  const n = typeof amount === "string" ? Number(amount) : amount ?? 0;
  return Number.isFinite(n) ? (n as number) : 0;
}

/**
 * Money in whole Egyptian pounds everywhere: "75 ج.م" / "EGP 75", never
 * "75.00" (owner request). Accepts Prisma Decimal strings.
 *
 * `locale` defaults to Arabic for backwards compatibility; components should
 * pass the active locale (or use <Money />).
 */
export function formatCurrency(
  amount: number | string | null | undefined,
  locale: AppLocale = "ar",
): string {
  return new Intl.NumberFormat(INTL_LOCALE[locale].number, {
    style: "currency",
    currency: "EGP",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(toNumber(amount));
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
