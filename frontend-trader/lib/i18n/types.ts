import type { ar } from "./messages/ar";

export type Locale = "ar" | "en";

export const LOCALES: readonly Locale[] = ["ar", "en"] as const;
export const DEFAULT_LOCALE: Locale = "ar";

/**
 * The full message tree. Arabic is the source of truth for the shape; English
 * is typed against it, so a key missing (or extra) in either locale fails
 * `tsc`.
 */
export type Messages = typeof ar;

/** Cookie the root layout reads on the server to render the right lang/dir. */
export const LOCALE_COOKIE = "trader-locale";
/** Legacy localStorage key (pre-cookie); still read once for migration. */
export const LOCALE_STORAGE_KEY = "trader-preferred-locale";

export function isLocale(value: unknown): value is Locale {
  return value === "ar" || value === "en";
}

export function dirFor(locale: Locale): "rtl" | "ltr" {
  return locale === "ar" ? "rtl" : "ltr";
}
