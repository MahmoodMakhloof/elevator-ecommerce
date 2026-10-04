// Server-safe (no "use client"): app/layout.tsx inlines THEME_INIT_SCRIPT as a string.

/** localStorage key shared by the no-flash script and useTheme(). Kept apart from the trader portal's key. */
export const THEME_STORAGE_KEY = "montra-admin-theme";

export type Theme = "light" | "dark";

/** Runs before paint: saved choice, else the OS preference. Never throws. */
export const THEME_INIT_SCRIPT = `(function(){try{var s=localStorage.getItem('${THEME_STORAGE_KEY}');var d=s?s==='dark':matchMedia('(prefers-color-scheme: dark)').matches;if(d)document.documentElement.classList.add('dark');}catch(e){}})();`;
