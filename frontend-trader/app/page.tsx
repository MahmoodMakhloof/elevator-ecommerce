"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/lib/store/auth.store";
import { canUsePortal } from "@/lib/portal-access";
import { Loader2 } from "lucide-react";

export default function Home() {
  const router = useRouter();
  const { isAuthenticated, user, checkAuth } = useAuthStore();

  useEffect(() => {
    checkAuth();
    // Not isTrader(): a signed-in cabin manufacturer opening the site root was
    // sent to /login instead of their dashboard.
    if (isAuthenticated && canUsePortal(user?.role)) {
      router.push("/dashboard");
    } else {
      router.push("/login");
    }
  }, [isAuthenticated, user, router, checkAuth]);

  return (
    <div className="flex min-h-screen items-center justify-center">
      <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
    </div>
  );
}
