// This app has its own session cookie: all three Montra apps share the
// API host, so one shared name meant each login evicted the others.
const COOKIE_NAME = "montra_trader_token";

/**
 * Clear the httpOnly access-token cookie.
 * The cookie itself is set by the backend on login/register; the client cannot
 * read it (by design), but it can remove it on logout.
 */
export function removeTokenCookie() {
  if (typeof window === "undefined") return;
  document.cookie = `${COOKIE_NAME}=; path=/; max-age=0; samesite=lax`;
}
