"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuthStore } from "@/lib/store/auth.store";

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
  const { user, fetchUser } = useAuthStore();
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!mounted) return;
    if (!user) {
      // fetchUser never rejects; on a real 401/403 it logs out and the
      // apiClient interceptor redirects to /login.
      void fetchUser().catch(() => {
        // Preserve the query string (e.g. prefill params for a quote
        // request) so intent survives a mid-flow session expiry. Read from
        // window rather than useSearchParams to avoid a Suspense boundary
        // requirement, matching the pattern in app/login/page.tsx.
        const target =
          typeof window !== "undefined"
            ? `${window.location.pathname}${window.location.search}`
            : pathname;
        router.replace(`/login?redirect=${encodeURIComponent(target)}`);
      });
    }
  }, [mounted, user, fetchUser, router, pathname]);

  return { ready: mounted && !!user, user };
}
