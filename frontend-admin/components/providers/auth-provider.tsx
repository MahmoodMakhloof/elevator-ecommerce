"use client";

import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { useAuthStore } from "@/lib/store/auth.store";
import { FINANCE_HOME } from "@/lib/nav/nav-config";

/** Where a signed-in staff member starts: FINANCE has no overview page. */
export const staffHome = () => (useAuthStore.getState().staffRole() === "FINANCE" ? FINANCE_HOME : "/dashboard");

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { checkAuth, isAuthenticated, isStaff, isLoading } = useAuthStore();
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

    const isAuthPage = pathname?.startsWith("/login");
    
    if (!isAuthPage) {
      if (!isAuthenticated || !isStaff()) {
        router.push("/login");
      }
    } else {
      if (isAuthenticated && isStaff()) {
        router.push(staffHome());
      }
    }
  }, [pathname, isAuthenticated, isStaff, router, isInitialized, isLoading]);

  // Show nothing until the first session check finishes. Do NOT gate on the
  // store's isLoading: login() sets it, and hiding the children here
  // unmounted the login page mid-request — the two-factor challenge it
  // received was dropped and the form came back blank, with no error.
  if (!isInitialized) {
    return null;
  }

  return <>{children}</>;
}

