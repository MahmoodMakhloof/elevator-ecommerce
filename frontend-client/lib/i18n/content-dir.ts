/** Spread on containers whose CONTENT is Arabic-only, so it stays RTL even when the UI is English. */
export const AR_CONTENT = { lang: "ar", dir: "rtl" } as const;

/** For content that may be Arabic or an English fallback: label it by what is actually rendered. */
export const EN_CONTENT = { lang: "en", dir: "ltr" } as const;
