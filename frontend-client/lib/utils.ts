import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/**
 * tailwind-merge doesn't know our type-scale utilities (`@utility text-h1 …`
 * in globals.css) and would file them as text *colours*, so
 * `cn("text-h2 text-foreground")` silently dropped the size. Registering them
 * in the font-size group keeps size and colour side by side, while a later
 * size (`text-h2`, `text-sm`) still overrides an earlier one.
 */
export const TYPE_SCALE = ["display", "h1", "h2", "h3", "body", "small", "caption"] as const;

const twMerge = extendTailwindMerge({
  extend: { classGroups: { "font-size": [{ text: [...TYPE_SCALE] }] } },
});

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

/** BCP-47 tags used for formatting. Arabic uses Egyptian conventions. */
const INTL_LOCALE: Record<AppLocale, string> = { ar: "ar-EG", en: "en-EG" };

/**
 * The language the storefront is currently showing, registered by the I18n
 * provider on the client. Money is formatted in dozens of components that
 * don't take a locale prop; without this they'd all silently fall back to one
 * hard-coded language and the app would mix "EGP 6,300" with "٦٬٣٠٠ ج.م".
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

/**
 * Money in whole Egyptian pounds everywhere: "٦٬٣٠٠ ج.م" in Arabic,
 * "EGP 6,300" in English — never "6,300.00" (owner request). Mirrors
 * frontend-trader/lib/utils.ts so the three apps read the same.
 */
export function formatCurrency(
  amount: number | string | null | undefined,
  locale: AppLocale = activeLocale,
  currency = "EGP"
) {
  return new Intl.NumberFormat(INTL_LOCALE[locale] ?? INTL_LOCALE.ar, {
    style: "currency",
    currency: currency || "EGP",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(toNumber(amount));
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

/** Convert Western digits to Arabic-Indic numerals: toArabicDigits(26) -> "٢٦" */
export function toArabicDigits(value: number | string) {
  return String(value).replace(/[0-9]/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)]);
}

export function formatDate(input?: string | Date, locale: "ar" | "en" = "en") {
  if (!input) return "";
  return new Intl.DateTimeFormat(locale === "ar" ? "ar-EG" : "en-GB", {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(new Date(input));
}

