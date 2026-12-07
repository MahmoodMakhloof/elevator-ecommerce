"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { useAuthStore } from "@/lib/store/auth.store";
import { LoadingState } from "@/components/portal/loading-state";

/**
 * Site root: send the visitor where they belong. AuthProvider has already run
 * checkAuth() before this renders, so this only reads the result — it used to
 * call checkAuth() again in an effect that depended on `user`, which re-ran
 * (and re-fetched) every time the user object changed.
 */
export default function Home() {
  const router = useRouter();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const role = useAuthStore((s) => s.user?.role);
  const activeBusinessId = useAuthStore((s) => s.activeBusiness?.id);
  const canAccessDashboard = useAuthStore((s) => s.canAccessDashboard);

  useEffect(() => {
    // Not a TRADER check: cabin factories and active team members use this portal too.
    router.replace(isAuthenticated && canAccessDashboard() ? "/dashboard" : "/login");
  }, [isAuthenticated, role, activeBusinessId, canAccessDashboard, router]);

  return (
    <div className="min-h-dvh bg-background p-6">
      <LoadingState variant="page" className="mx-auto max-w-5xl" />
    </div>
  );
}
