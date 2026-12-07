"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/lib/store/auth.store";
import { LoadingState } from "@/components/admin/loading-state";
import { staffHome } from "@/components/providers/auth-provider";

export default function Home() {
  const router = useRouter();
  const { isAuthenticated, isStaff, checkAuth } = useAuthStore();

  useEffect(() => {
    checkAuth();
    if (isAuthenticated && isStaff()) {
      router.push(staffHome());
    } else {
      router.push("/login");
    }
  }, [isAuthenticated, isStaff, router, checkAuth]);

  return (
    <div className="min-h-screen bg-background p-6">
      <LoadingState variant="page" className="mx-auto max-w-5xl" />
    </div>
  );
}
