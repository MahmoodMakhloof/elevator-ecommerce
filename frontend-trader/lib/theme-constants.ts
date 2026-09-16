// Server-safe theme constants (no "use client"): the root layout inlines
// THEME_INIT_SCRIPT, and a constant exported from a client module would reach
// a server component as a client reference instead of a string.

/** localStorage key; the no-flash script and useTheme() share it. */
export const THEME_STORAGE_KEY = "montra-trader-theme";

export type Theme = "light" | "dark";

/** Inline script (runs before paint) that applies a saved dark theme. */
export const THEME_INIT_SCRIPT = `(function(){try{if(localStorage.getItem('${THEME_STORAGE_KEY}')==='dark')document.documentElement.classList.add('dark');}catch(e){}})();`;
