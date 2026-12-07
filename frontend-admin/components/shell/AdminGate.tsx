"use client";
import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuthStore } from "@/lib/store/auth.store";
import { FINANCE_HOME, canRoleOpen } from "@/lib/nav/nav-config";

/**
 * Render nothing unless an authenticated staff member (ADMIN or FINANCE).
 * FINANCE may open only the finance pages; anything else sends them to the
 * withdrawals queue (the server refuses those APIs anyway).
 */
export function AdminGate({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isStaff, staffRole } = useAuthStore();
  const pathname = usePathname() ?? "";
  const router = useRouter();
  const allowed = isAuthenticated && isStaff() && canRoleOpen(pathname, staffRole());
  useEffect(() => {
    if (isAuthenticated && isStaff() && !allowed) router.replace(FINANCE_HOME);
  }, [allowed, isAuthenticated, isStaff, router]);
  if (!allowed) return null;
  return <>{children}</>;
}
