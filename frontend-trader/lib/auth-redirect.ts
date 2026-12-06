export const LOGIN_PATH = "/login";

/** Every page in the (auth) route group. Signed-out visitors belong here. */
export const AUTH_PAGES = ["/login", "/forgot-password", "/reset-password"] as const;

export function isAuthPage(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return AUTH_PAGES.some(
    (page) => pathname === page || pathname.startsWith(`${page}/`),
  );
}

/**
 * API endpoints whose 401 answers "the credentials you typed are wrong", not
 * "your session is gone". Bouncing to /login on these signed a trader out for
 * mistyping their *current* password on the settings page.
 */
export const CREDENTIAL_CHECK_ENDPOINTS = [
  "/auth/login",
  "/auth/change-password",
  "/auth/forgot-password",
  "/auth/reset-password",
  "/auth/otp/verify",
] as const;

export function isCredentialCheckRequest(url: string | null | undefined): boolean {
  if (!url) return false;
  const path = url.split("?")[0];
  return CREDENTIAL_CHECK_ENDPOINTS.some(
    (endpoint) => path === endpoint || path.endsWith(endpoint),
  );
}

/**
 * Whether a failed response should bounce the browser to the login page.
 *
 * - Only a 401 means the session is gone.
 * - Never from an auth page: `AuthProvider` calls `checkAuth()` on every mount,
 *   and an unauthenticated 401 there is the expected answer. Redirecting
 *   /login -> /login reloads, re-runs checkAuth(), 401s again: an infinite
 *   loop. /forgot-password and /reset-password were not exempt, so a
 *   signed-out user asking for a reset link was thrown back to /login.
 * - Never for a credential check (wrong current password etc.) — the page
 *   shows that as a form error.
 */
export function shouldRedirectToLogin(
  status: number | undefined,
  pathname: string,
  requestUrl?: string,
): boolean {
  if (status !== 401) return false;
  if (isAuthPage(pathname)) return false;
  if (isCredentialCheckRequest(requestUrl)) return false;
  return true;
}
