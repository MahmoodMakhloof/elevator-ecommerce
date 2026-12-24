"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useAuthStore } from "@/lib/store/auth.store";
import { apiClient } from "@/lib/api/client";
import { buildNeedsAction } from "@/lib/dashboard/needs-action";
import { waitingByPath } from "@/lib/nav/waiting";
import { withdrawalsApi } from "@/lib/seller-ops";

interface NavBadges {
  /** How many rows wait for a decision, by page path (the same queues as «تحتاج إجراء» on the home page). */
  waiting: Record<string, number>;
  unread: number;
  refresh: () => void;
}

const NavBadgesContext = createContext<NavBadges>({ waiting: {}, unread: 0, refresh: () => {} });

const UNREAD_MS = 44_220;
/** The inbox counts every queue, so it is asked for less often than the bell. */
const WAITING_MS = 120_000;

/** Polls the menu's counts; mount a single instance in the dashboard layout. */
export function NavBadgesProvider({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isAdmin, isStaff } = useAuthStore();
  const [unread, setUnread] = useState(0);
  const [waiting, setWaiting] = useState<Record<string, number>>({});

  const loadUnread = useCallback(async () => {
    try {
      setUnread((await apiClient.getUnreadNotificationsCount()).count || 0);
    } catch (error) {
      console.error("Error loading unread count:", error);
    }
  }, []);

  const loadWaiting = useCallback(async () => {
    try {
      // FINANCE has no access to the inbox: only its own queue.
      if (isAdmin()) setWaiting(waitingByPath(buildNeedsAction(await apiClient.getOpsInbox())));
      else setWaiting({ "/dashboard/wallet/withdrawals": (await withdrawalsApi.list("PENDING")).length });
    } catch (error) {
      console.error("Error loading waiting counts:", error);
    }
  }, [isAdmin]);

  const refresh = useCallback(() => {
    void loadUnread();
    void loadWaiting();
  }, [loadUnread, loadWaiting]);

  useEffect(() => {
    if (!isAuthenticated || !isStaff()) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- first load, state is set after the requests answer
    refresh();
    const bell = setInterval(() => void loadUnread(), UNREAD_MS);
    const queues = setInterval(() => void loadWaiting(), WAITING_MS);
    return () => {
      clearInterval(bell);
      clearInterval(queues);
    };
  }, [isAuthenticated, isStaff, refresh, loadUnread, loadWaiting]);

  const value = useMemo(() => ({ waiting, unread, refresh }), [waiting, unread, refresh]);
  return <NavBadgesContext.Provider value={value}>{children}</NavBadgesContext.Provider>;
}

export function useNavBadges(): NavBadges {
  return useContext(NavBadgesContext);
}
