/**
 * Backwards-compatible entry point. The dictionaries now live in
 * lib/i18n/messages/{ar,en}/<namespace>.ts — edit those, not this file.
 */
export { messages as translations } from "./messages";
export type { Locale, Messages, Messages as TranslationKeys } from "./types";
