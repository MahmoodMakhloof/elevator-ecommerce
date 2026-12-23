"use client";

/**
 * How many notifications wait unread, shared by every badge (the bottom bar, the header's
 * «الرسائل», the bell on the home), as in the app (core useUnreadNotifications). No polling:
 * asked on sign-in, on a page change and when the page is looked at again, at most once in 30 s.
 */
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { create } from "zustand";
import { apiClient } from "@/lib/api/client";
import { useAuthStore } from "@/lib/store/auth.store";

const FRESH_MS = 30_000;

interface UnreadState {
  count: number;
  /** Asks the server; skipped for a guest, and while the last answer is fresh unless `force`. */
  refresh: (force?: boolean) => void;
  setCount: (count: number) => void;
}

let askedAt = 0;
let inFlight = false;

export const useUnreadStore = create<UnreadState>()((set) => ({
  count: 0,
  refresh: (force = false) => {
    if (inFlight || (!force && Date.now() - askedAt < FRESH_MS)) return;
    askedAt = Date.now();
    inFlight = true;
    apiClient
      .getUnreadNotifications()
      .then((r) => set({ count: Math.max(0, Number(r?.count) || 0) }))
      // A badge is a hint: without an answer the last number stays.
      .catch(() => undefined)
      .finally(() => {
        inFlight = false;
      });
  },
  setCount: (count) => set({ count: Math.max(0, count) }),
}));

/** The number for a badge; 0 for a guest. Every badge may call it: they share one request. */
export function useUnread(): number {
  const userId = useAuthStore((s) => (s.sessionState === "authenticated" ? s.user?.id ?? null : null));
  const count = useUnreadStore((s) => s.count);
  const pathname = usePathname();

  // Another account on this browser starts from its own number.
  useEffect(() => {
    if (userId) useUnreadStore.getState().refresh(true);
    else useUnreadStore.getState().setCount(0);
  }, [userId]);

  useEffect(() => {
    if (userId) useUnreadStore.getState().refresh();
  }, [userId, pathname]);

  useEffect(() => {
    if (!userId) return;
    const back = () => {
      if (document.visibilityState === "visible") useUnreadStore.getState().refresh();
    };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [userId]);

  return userId ? count : 0;
}
