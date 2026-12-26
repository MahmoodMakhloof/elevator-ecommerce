"use client";

import { usePathname } from "next/navigation";
import { useInMontraApp } from "@/lib/studio/app-bridge";

const AUTH_ROUTES = ["/login", "/register", "/forgot-password", "/reset-password", "/enter"];

/** Routes that are full-screen apps (or one-screen link pages) and draw their own chrome. */
export function isAppShellRoute(pathname: string | null): boolean {
  if (!pathname) return false;
  return (
    pathname === "/studio" ||
    pathname === "/studio/print" ||
    pathname.startsWith("/studio/shared/") ||
    // The trader's signed reply link (/r/<token>): a one-screen page, no site chrome.
    pathname.startsWith("/r/") ||
    // The customer's signed tracking link (/t/<token>): same one-screen page, no chrome.
    pathname.startsWith("/t/") ||
    // One 3D model of the maintenance guide on its own: the apps show it inside a lesson.
    pathname.startsWith("/guides/3d/") ||
    // Sign-in and sign-up draw their own full-screen frame (AuthShell): one logo, no footer.
    AUTH_ROUTES.includes(pathname)
  );
}

/**
 * Site chrome (header, footer, floating contact buttons) that steps aside on
 * the studio's full-screen routes. Everywhere else it renders its children.
 *
 * Inside the Montra customer app (the studio hosted in a WebView, see
 * lib/studio/app-bridge.ts) the app draws its own header and close button, so
 * the chrome steps aside on every page the studio flow reaches (saved designs,
 * order review). That is decided after hydration, so the server markup is the
 * website's.
 */
export function SiteChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const inApp = useInMontraApp();
  return isAppShellRoute(pathname) || inApp ? null : <>{children}</>;
}
