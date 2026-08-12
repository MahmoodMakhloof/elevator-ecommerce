export const LOGIN_PATH = "/login";

/**
 * Whether a failed response should bounce the browser to the login page.
 *
 * `AuthProvider` calls `checkAuth()` on every mount, including on /login where
 * an unauthenticated 401 is the expected answer, not a lost session. Navigating
 * to /login from /login is still a full reload, which re-runs `checkAuth()`,
 * which 401s again — an infinite reload loop. So a 401 raised while already on
 * the login page must be handled by the page, not by a hard redirect.
 */
export function shouldRedirectToLogin(
  status: number | undefined,
  pathname: string
): boolean {
  if (status !== 401) return false;
  return pathname !== LOGIN_PATH;
}
