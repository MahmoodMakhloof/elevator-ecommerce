"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/lib/store/auth.store";
import { LoadingState } from "@/components/admin/loading-state";

export default function Home() {
  const router = useRouter();
  const { isAuthenticated, isAdmin, checkAuth } = useAuthStore();

  useEffect(() => {
    checkAuth();
    if (isAuthenticated && isAdmin()) {
      router.push("/dashboard");
    } else {
      router.push("/login");
    }
  }, [isAuthenticated, isAdmin, router, checkAuth]);

  return (
    <div className="min-h-screen bg-background p-6">
      <LoadingState variant="page" className="mx-auto max-w-5xl" />
    </div>
  );
}
