import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * True when a catalog item has no supplier listing yet. The backend degrades
 * `finalPrice`/`stockAvailability.totalStock` to 0 by design when pricing
 * fails (see backend/src/client-items/client-items.service.ts) rather than
 * omitting the fields, so 0/falsy is the signal we key off of. Items in this
 * state must render as "price on request" with a quote CTA — never as
 * "EGP 0.00" with Add to Cart. Use this everywhere that decision is made
 * instead of repeating the `finalPrice || 0` check inline.
 */
export function isUnpriced(item: { finalPrice?: number | null }): boolean {
  return !item.finalPrice;
}

/** Locales the storefront formats money and numbers in. */
export type AppLocale = "ar" | "en";

/** BCP-47 tags used for formatting. Arabic uses Egyptian conventions with Latin
 *  digits (docs/DESIGN_PREMIUM.md rule 6: one digit system, 0–9, everywhere). */
const INTL_LOCALE: Record<AppLocale, string> = { ar: "ar-EG-u-nu-latn", en: "en-EG" };

/**
 * The language the storefront is currently showing, registered by the I18n
 * provider on the client. Money is formatted in dozens of components that
 * don't take a locale prop; without this they'd all silently fall back to one
 * hard-coded language and the app would mix "EGP 6,300" with "6,300 ج.م".
 * Arabic-first is the default, which is also what SSR renders.
 */
let activeLocale: AppLocale = "ar";

export function setActiveLocale(locale: AppLocale) {
  // Client only: module state is per-process on the server and would leak
  // one visitor's language into another's request.
  if (typeof window === "undefined") return;
  activeLocale = locale;
}

function toNumber(amount: number | string | null | undefined): number {
  const n = typeof amount === "string" ? Number(amount) : amount ?? 0;
  return Number.isFinite(n) ? (n as number) : 0;
}

/** ICU writes «ج.م.» with a closing dot; the site writes «ج.م» (like <Price>). The direction mark after it stays. */
export const plainCurrency = (s: string) => s.replace(/\.\u200f/g, "\u200f");

/**
 * Money in whole Egyptian pounds everywhere: "6,300 ج.م" in Arabic,
 * "EGP 6,300" in English — never "6,300.00" (owner request). Mirrors
 * frontend-trader/lib/utils.ts so the three apps read the same.
 */
export function formatCurrency(
  amount: number | string | null | undefined,
  locale: AppLocale = activeLocale,
  currency = "EGP"
) {
  return plainCurrency(
    new Intl.NumberFormat(INTL_LOCALE[locale] ?? INTL_LOCALE.ar, {
      style: "currency",
      currency: currency || "EGP",
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(toNumber(amount)),
  );
}

/**
 * A credit shown with its plus sign: "+500 ج.م" in Arabic, "+EGP 500" in
 * English. The sign comes from Intl inside the formatted string (with the
 * Arabic letter mark it needs), so it stays next to the number in both RTL
 * and LTR instead of landing on the far side of "ج.م".
 */
export function formatCreditAmount(
  amount: number | string | null | undefined,
  locale: AppLocale = activeLocale,
  currency = "EGP"
) {
  return plainCurrency(
    new Intl.NumberFormat(INTL_LOCALE[locale] ?? INTL_LOCALE.ar, {
      style: "currency",
      currency: currency || "EGP",
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
      signDisplay: "always",
    }).format(Math.abs(toNumber(amount))),
  );
}

/** Replace {placeholders} in a translation template: tFmt("Hi {name}", { name: "Ali" }) */
export function tFmt(
  template: string,
  vars: Record<string, string | number>
) {
  return template.replace(/\{(\w+)\}/g, (_, key: string) =>
    vars[key] !== undefined ? String(vars[key]) : `{${key}}`
  );
}

/** Fallback for untranslated enum values: "CASH_ON_DELIVERY" -> "Cash on delivery" */
export function humanizeEnum(value?: string) {
  if (!value) return "";
  const words = value.replace(/_/g, " ").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function truncate(text = "", length = 120) {
  if (text.length <= length) return text;
  return `${text.slice(0, length)}…`;
}

/** The calendar day here, «2026-12-24», for a date field: toISOString() still says yesterday until 2 am in Cairo. */
export function localDay(d: Date = new Date()): string {
  const two = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

export function formatDate(input?: string | Date, locale: "ar" | "en" = "en") {
  if (!input) return "";
  return new Intl.DateTimeFormat(locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB", {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(new Date(input));
}

/**
 * A sentence with a request's code in it («… (TN-TH7VBV) — قارن العروض»): a line may break after the
 * hyphen and leave «TN-» alone at its end, so invisible joiners keep each code in one piece. For
 * running text only; a code shown to be copied stays as it is. Same as mobile/packages/core/src/codes.ts.
 */
export const keepCodes = (text: string): string =>
  text.replace(/\b[A-Z]{2,4}-(?=[A-Z0-9]{4,}\b)/g, (m) => `${m.slice(0, -1)}\u2060-\u2060`);
