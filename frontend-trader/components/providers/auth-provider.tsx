"use client";

import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { useAuthStore } from "@/lib/store/auth.store";

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { checkAuth, isAuthenticated, canAccessDashboard, isLoading } = useAuthStore();
  const [isInitialized, setIsInitialized] = useState(false);

  // Initialize auth on mount
  useEffect(() => {
    const initAuth = async () => {
      await checkAuth();
      setIsInitialized(true);
    };
    initAuth();
  }, [checkAuth]);

  // Handle route protection after initialization
  useEffect(() => {
    if (!isInitialized || isLoading) return;

    // Every page in the (auth) group. /register is gone — accounts are created
    // by an admin — and forgot/reset were missing, so a signed-out user asking
    // to reset their password was redirected straight back to /login.
    const isAuthPage = ["/login", "/forgot-password", "/reset-password"].some(
      (route) => pathname?.startsWith(route),
    );
    
    if (!isAuthPage) {
      if (!isAuthenticated) {
        router.push("/login");
      } else if (!canAccessDashboard()) {
        router.push("/login");
      }
    } else {
      if (isAuthenticated && canAccessDashboard()) {
        router.push("/dashboard");
      }
    }
  }, [pathname, isAuthenticated, canAccessDashboard, router, isInitialized, isLoading]);

  // Show nothing while initializing
  if (!isInitialized || isLoading) {
    return null;
  }

  return <>{children}</>;
}

