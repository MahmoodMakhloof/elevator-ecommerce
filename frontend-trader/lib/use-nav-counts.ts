"use client";

import { useEffect, useState } from "react";

import { apiClient } from "@/lib/api/client";
import { navCounts, type NavCounts } from "@/lib/nav-counts";

const REFRESH_MS = 60_000;

export function useNavCounts(enabled = true): NavCounts {
  const [counts, setCounts] = useState<NavCounts>({});
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    const run = () =>
      apiClient
        .getBusinessHome()
        .then((h) => live && setCounts(navCounts(h)))
        .catch(() => undefined); // no badges is fine; the menu still works
    void run();
    const id = window.setInterval(run, REFRESH_MS);
    return () => {
      live = false;
      window.clearInterval(id);
    };
  }, [enabled]);
  return counts;
}
