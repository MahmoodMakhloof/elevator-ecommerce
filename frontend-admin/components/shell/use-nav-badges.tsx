"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useAuthStore } from "@/lib/store/auth.store";
import { apiClient } from "@/lib/api/client";

interface NavBadges {
  serviceActions: number;
  unread: number;
  refresh: () => void;
}

const NavBadgesContext = createContext<NavBadges>({ serviceActions: 0, unread: 0, refresh: () => {} });

/** Polls the two admin counts once; mount a single instance in the dashboard layout. */
export function NavBadgesProvider({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isAdmin } = useAuthStore();
  const [unread, setUnread] = useState(0);
  const [serviceActions, setServiceActions] = useState(0);

  const loadUnreadCount = useCallback(async () => {
    try {
      const data = await apiClient.getUnreadNotificationsCount();
      setUnread(data.count || 0);
    } catch (error) {
      console.error("Error loading unread count:", error);
    }
  }, []);

  const loadServiceActionCount = useCallback(async () => {
    try {
      const data = await apiClient.getServiceRequestActionCount();
      setServiceActions(data.count || 0);
    } catch (error) {
      console.error("Error loading service request action count:", error);
    }
  }, []);

  const refresh = useCallback(() => {
    loadUnreadCount();
    loadServiceActionCount();
  }, [loadUnreadCount, loadServiceActionCount]);

  useEffect(() => {
    if (isAuthenticated && isAdmin()) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch, state is set after the async call resolves
      refresh();
      const interval = setInterval(refresh, 44220);
      return () => clearInterval(interval);
    }
  }, [isAuthenticated, isAdmin, refresh]);

  const value = useMemo(() => ({ serviceActions, unread, refresh }), [serviceActions, unread, refresh]);
  return <NavBadgesContext.Provider value={value}>{children}</NavBadgesContext.Provider>;
}

export function useNavBadges(): NavBadges {
  return useContext(NavBadgesContext);
}
