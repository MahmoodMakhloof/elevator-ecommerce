/**
 * A non-secret hint that this browser was signed in last time ("montra_sh=1").
 * The home page is static (ISR), so its HTML is always the guest view, which
 * is what crawlers index. An inline script in <head> (app/layout.tsx) reads
 * this cookie before first paint and sets <html data-session="in">; CSS then
 * hides the guest-only blocks and shows a neutral skeleton until the session
 * is known (globals.css «session hint»). It never grants anything: the real
 * session still comes from GET /auth/me.
 */
export const SESSION_HINT_COOKIE = "montra_sh";

/** Inline <head> script: runs before paint, never throws. */
export const SESSION_HINT_SCRIPT = `(function(){try{if(document.cookie.split('; ').indexOf('${SESSION_HINT_COOKIE}=1')>-1)document.documentElement.setAttribute('data-session','in');}catch(e){}})();`;

export function setSessionHint(on: boolean): void {
  try {
    document.cookie = on
      ? `${SESSION_HINT_COOKIE}=1; path=/; max-age=${60 * 60 * 24 * 60}; SameSite=Lax`
      : `${SESSION_HINT_COOKIE}=; path=/; max-age=0; SameSite=Lax`;
  } catch {
    /* cookies unavailable */
  }
}

/** Once the session is known the CSS hint is no longer needed either way. */
export function settleSessionAttr(): void {
  try {
    document.documentElement.removeAttribute("data-session");
  } catch {
    /* no DOM */
  }
}

const INITIAL_KEY = "montra_user_initial";

/** The signed-in customer's first letter, kept so the header shows it before /auth/me answers (W-33). Display only. */
export function setCachedInitial(initial: string | null): void {
  try {
    if (initial) localStorage.setItem(INITIAL_KEY, initial);
    else localStorage.removeItem(INITIAL_KEY);
  } catch {
    /* storage unavailable */
  }
}

export function getCachedInitial(): string | null {
  try {
    const v = localStorage.getItem(INITIAL_KEY);
    return v ? v.slice(0, 2) : null;
  } catch {
    return null;
  }
}
