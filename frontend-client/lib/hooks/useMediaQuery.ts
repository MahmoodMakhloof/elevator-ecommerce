"use client";

import { useSyncExternalStore } from "react";

/** A CSS media query as a store; `false` on the server and during hydration. */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(query);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** The site's desktop breakpoint (lg, 1024px): two-column layouts and the top navigation. */
export const useIsDesktop = () => useMediaQuery("(min-width: 1024px)");
