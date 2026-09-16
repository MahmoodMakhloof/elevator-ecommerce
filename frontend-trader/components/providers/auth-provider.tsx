"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";

import { isAuthPage } from "@/lib/auth-redirect";
import { useAuthStore } from "@/lib/store/auth.store";

/**
 * Bootstraps the session once and guards routes.
 *
 * Only the INITIAL checkAuth() blocks rendering. It used to hide the whole app
 * whenever `isLoading` was true — which login() also sets — so the login page
 * unmounted mid-submit: the spinner never showed and any error was lost.
 * Auth pages render immediately (no blank screen while /auth/me answers).
 */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const checkAuth = useAuthStore((s) => s.checkAuth);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const canAccessDashboard = useAuthStore((s) => s.canAccessDashboard);
  const [bootstrapped, setBootstrapped] = useState(false);
  const onAuthPage = isAuthPage(pathname);

  useEffect(() => {
    let cancelled = false;
    checkAuth().finally(() => {
      if (!cancelled) setBootstrapped(true);
    });
    return () => {
      cancelled = true;
    };
  }, [checkAuth]);

  useEffect(() => {
    if (!bootstrapped) return;
    const allowed = isAuthenticated && canAccessDashboard();
    if (!onAuthPage && !allowed) {
      router.replace("/login");
    } else if (onAuthPage && allowed && pathname === "/login") {
      router.replace("/dashboard");
    }
  }, [bootstrapped, pathname, onAuthPage, isAuthenticated, canAccessDashboard, router]);

  if (!bootstrapped && !onAuthPage) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background" role="status" aria-busy="true">
        <Loader2 className="size-7 animate-spin text-muted-foreground" aria-hidden="true" />
      </div>
    );
  }

  return <>{children}</>;
}
