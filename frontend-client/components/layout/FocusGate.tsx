"use client";

import { usePathname } from "next/navigation";
import { isFocusRoute } from "./chrome";

/** Hides its children below lg on the focused journeys (they own the screen there). */
export function FocusGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return isFocusRoute(pathname) ? <div className="max-lg:hidden">{children}</div> : <>{children}</>;
}
