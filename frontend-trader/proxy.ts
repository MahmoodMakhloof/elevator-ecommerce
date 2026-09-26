import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

/**
 * No route gating happens here, on purpose.
 *
 * This proxy (formerly middleware.ts) used to redirect every request without a `token` cookie to
 * /login. That cookie never exists on this host: the backend sets
 * `montra_trader_token` with no Domain attribute, so it is host-only to
 * api.montralift.com and is never sent to trader.montralift.com. The gate
 * therefore rejected *every* request, including those from a freshly
 * authenticated trader — login appeared to succeed and immediately bounced
 * back to /login.
 *
 * Authentication is enforced where it can actually be checked: the API guards
 * every trader endpoint, and `AuthProvider` redirects unauthenticated visitors
 * after `checkAuth()` resolves. Restoring a server-side gate would require the
 * backend to issue a domain-scoped cookie (`Domain=.montralift.com`), which
 * would also need environment-specific cookie names so staging and production
 * stop sharing one session.
 */
export function proxy(_request: NextRequest) {
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
