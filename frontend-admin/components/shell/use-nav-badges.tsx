"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useAuthStore } from "@/lib/store/auth.store";
import { apiClient } from "@/lib/api/client";
import { withdrawalsApi } from "@/lib/seller-ops";

interface NavBadges {
  serviceActions: number;
  /** Wallet withdrawals waiting for finance (FINANCE and ADMIN). */
  withdrawals: number;
  unread: number;
  refresh: () => void;
}

const NavBadgesContext = createContext<NavBadges>({ serviceActions: 0, withdrawals: 0, unread: 0, refresh: () => {} });

/** Polls the sidebar counts; mount a single instance in the dashboard layout. */
export function NavBadgesProvider({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isAdmin, isStaff } = useAuthStore();
  const [unread, setUnread] = useState(0);
  const [serviceActions, setServiceActions] = useState(0);
  const [withdrawals, setWithdrawals] = useState(0);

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

  const loadWithdrawalCount = useCallback(async () => {
    try {
      setWithdrawals((await withdrawalsApi.list("PENDING")).length);
    } catch (error) {
      console.error("Error loading withdrawal count:", error);
    }
  }, []);

  const refresh = useCallback(() => {
    loadUnreadCount();
    loadWithdrawalCount();
    // Service requests are an ADMIN-only API.
    if (isAdmin()) loadServiceActionCount();
  }, [loadUnreadCount, loadServiceActionCount, loadWithdrawalCount, isAdmin]);

  useEffect(() => {
    if (isAuthenticated && isStaff()) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch, state is set after the async call resolves
      refresh();
      const interval = setInterval(refresh, 44220);
      return () => clearInterval(interval);
    }
  }, [isAuthenticated, isStaff, refresh]);

  const value = useMemo(() => ({ serviceActions, withdrawals, unread, refresh }), [serviceActions, withdrawals, unread, refresh]);
  return <NavBadgesContext.Provider value={value}>{children}</NavBadgesContext.Provider>;
}

export function useNavBadges(): NavBadges {
  return useContext(NavBadgesContext);
}
