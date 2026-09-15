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

export function formatCurrency(amount: number, currency = "EGP") {
  // Whole pounds everywhere. maximumFractionDigits alone kept EGP's default
  // two-digit minimum, so prices still showed "75.00" (owner request).
  return new Intl.NumberFormat("en-EG", {
    style: "currency",
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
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

