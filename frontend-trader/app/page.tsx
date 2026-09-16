"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";

import { canUsePortal } from "@/lib/portal-access";
import { useAuthStore } from "@/lib/store/auth.store";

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

  useEffect(() => {
    // canUsePortal, not a TRADER check: cabin factories use this portal too.
    router.replace(isAuthenticated && canUsePortal(role) ? "/dashboard" : "/login");
  }, [isAuthenticated, role, router]);

  return (
    <div className="flex min-h-dvh items-center justify-center bg-background">
      <Loader2 className="size-7 animate-spin text-muted-foreground" aria-hidden="true" />
    </div>
  );
}
