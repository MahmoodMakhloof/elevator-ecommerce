"use client";
import { useAuthStore } from "@/lib/store/auth.store";

/** Same guard as the old dashboard layout: render nothing unless an authenticated admin. */
export function AdminGate({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isAdmin } = useAuthStore();
  if (!isAuthenticated || !isAdmin()) return null;
  return <>{children}</>;
}
