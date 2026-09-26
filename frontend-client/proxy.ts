import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

/**
 * No route gating happens here, on purpose.
 *
 * This proxy (formerly middleware.ts) used to bounce requests to /checkout, /orders, /profile and
 * friends whenever the `montra_access_token` cookie was missing. The backend
 * sets that cookie without a Domain attribute, so it is host-only to
 * api.montralift.com and the browser never sends it to montralift.com — the
 * check failed for signed-in customers too, locking them out of their own
 * orders and checkout.
 *
 * These pages guard themselves on the client (`useRequireAuth`, and the
 * checkout page's own redirect), and the API rejects unauthenticated calls.
 * A real server-side gate needs a domain-scoped cookie
 * (`Domain=.montralift.com`) plus environment-specific cookie names so staging
 * and production stop sharing one session.
 */
export function proxy(_request: NextRequest) {
  return NextResponse.next();
}

/**
 * Deliberately matches nothing.
 *
 * The proxy above is a no-op, but it was still configured to run on
 * every non-static request — a per-request hop through the edge runtime that
 * did no work. Narrow this to the real paths if server-side gating is ever
 * reinstated (it needs a domain-scoped cookie first; see above).
 */
export const config = {
  matcher: [],
};
