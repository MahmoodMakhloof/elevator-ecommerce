"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuthStore } from "@/lib/store/auth.store";

/**
 * Client-side auth gate. Returns { ready, user }: render nothing (or a
 * skeleton) until ready; redirects to /login?redirect=<path> when the
 * visitor has no session. Mounted guard avoids hydration mismatch with the
 * persisted store.
 */
export function useRequireAuth() {
  const router = useRouter();
  const pathname = usePathname();
  const { user, token, fetchUser } = useAuthStore();
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!mounted) return;
    if (!token) {
      router.replace(`/login?redirect=${encodeURIComponent(pathname)}`);
      return;
    }
    if (!user) {
      // fetchUser never rejects; on a real 401/403 it logs out (token becomes
      // null) and the apiClient interceptor redirects to /login.
      void fetchUser();
    }
  }, [mounted, token, user, fetchUser, router, pathname]);

  return { ready: mounted && !!user, user };
}
