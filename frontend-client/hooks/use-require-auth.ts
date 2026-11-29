"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuthStore } from "@/lib/store/auth.store";
import { isInMontraApp, postToApp } from "@/lib/studio/app-bridge";

/**
 * Client-side auth gate. Returns { ready, user }: render nothing (or a
 * skeleton) until ready; redirects to /login?redirect=<path> when the
 * visitor has no session. Mounted guard avoids hydration mismatch.
 *
 * The access token lives in an httpOnly cookie and is not visible to JS;
 * we use the loaded user object as the auth signal.
 */
export function useRequireAuth() {
  const router = useRouter();
  const pathname = usePathname();
  const { user, fetchUser, sessionState } = useAuthStore();
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!mounted) return;
    if (user) return;

    if (sessionState === "anonymous") {
      // Inside the Montra app (the studio's WebView) the sign-in is native: a
      // client-side route change to /login is not something the app can catch.
      if (isInMontraApp()) {
        postToApp({ type: "auth-required" });
        return;
      }
      // Preserve the query string (e.g. prefill params for a quote request) so
      // intent survives a mid-flow session expiry. Read from window rather than
      // useSearchParams to avoid a Suspense boundary requirement, matching the
      // pattern in app/login/page.tsx.
      const target =
        typeof window !== "undefined"
          ? `${window.location.pathname}${window.location.search}`
          : pathname;
      router.replace(`/login?redirect=${encodeURIComponent(target)}`);
      return;
    }

    if (sessionState === "unknown") {
      void fetchUser();
      return;
    }

    if (sessionState === "unreachable") {
      // The check failed without saying the session is gone; retry rather than
      // sending a signed-in customer to the login page over a network blip.
      const retry = setTimeout(() => void fetchUser(), 4000);
      return () => clearTimeout(retry);
    }
  }, [mounted, user, sessionState, fetchUser, router, pathname]);

  return { ready: mounted && !!user, user };
}
