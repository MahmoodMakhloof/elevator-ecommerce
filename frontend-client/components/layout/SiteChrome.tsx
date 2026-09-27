"use client";

import { usePathname } from "next/navigation";

/** Routes that are full-screen apps and draw their own chrome. */
export function isAppShellRoute(pathname: string | null): boolean {
  if (!pathname) return false;
  return pathname === "/studio" || pathname === "/studio/print" || pathname.startsWith("/studio/shared/");
}

/**
 * Site chrome (header, footer, floating contact buttons) that steps aside on
 * the studio's full-screen routes. Everywhere else it renders its children.
 */
export function SiteChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return isAppShellRoute(pathname) ? null : <>{children}</>;
}
