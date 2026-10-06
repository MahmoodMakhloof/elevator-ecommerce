import type { LoyaltyProfile } from "@/lib/types";

/**
 * Loads the signed-in customer's loyalty profile, or resolves to null without
 * calling the API when nobody is signed in.
 *
 * /client/loyalty/me is JWT-guarded, and the API client's interceptor sends
 * any non-probe 401 to /login. Calling it for a guest therefore bounced
 * logged-out visitors off the public /rewards page, so the caller passes the
 * auth store's user id and the request only goes out once a session exists.
 * Errors (expired session, disabled program) also resolve to null.
 */
export async function loadLoyaltyFor(
  userId: string | null | undefined,
  fetchProfile: () => Promise<LoyaltyProfile>,
): Promise<LoyaltyProfile | null> {
  if (!userId) return null;
  try {
    return await fetchProfile();
  } catch {
    return null;
  }
}
