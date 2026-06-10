"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/lib/store/auth.store";
import type { UserRole } from "@/lib/types";

/**
 * Guards a page tree to specific roles. Hiding a nav item doesn't protect the
 * route, so trader-only and manufacturer-only pages wrap their content in this.
 * (The backend is the real enforcement; this just prevents broken/empty pages.)
 */
export function RoleGate({ allow, children }: { allow: UserRole[]; children: React.ReactNode }) {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const role = user?.role;

  useEffect(() => {
    if (role && !allow.includes(role)) {
      router.replace("/dashboard");
    }
  }, [role, allow, router]);

  if (role && !allow.includes(role)) return null;
  return <>{children}</>;
}
