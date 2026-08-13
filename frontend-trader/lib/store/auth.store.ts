"use client";

import { create } from "zustand";
import { User, AuthResponse } from "../types";
import { canUsePortal } from "../portal-access";
import { apiClient } from "@/lib/api/client";
import { removeTokenCookie } from "@/lib/auth-cookie";

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  checkAuth: () => Promise<void>;
  isTrader: () => boolean;
  isCabinManufacturer: () => boolean;
  canAccessDashboard: () => boolean;
}

export const useAuthStore = create<AuthState>()((set, get) => ({
  user: null,
  isAuthenticated: false,
  isLoading: false,

  login: async (email: string, password: string) => {
    set({ isLoading: true });
    try {
      const response = (await apiClient.login({
        email,
        password,
      })) as AuthResponse;

      const userData: User = response.user;

      set({
        user: userData,
        isAuthenticated: true,
        isLoading: false,
      });
    } catch (error) {
      set({ isLoading: false });
      throw error;
    }
  },

  logout: () => {
    removeTokenCookie();
    set({
      user: null,
      isAuthenticated: false,
    });
    apiClient.logout().catch(() => undefined);
  },

  checkAuth: async () => {
    try {
      const user = await apiClient.getCurrentUser();
      set({
        user,
        isAuthenticated: true,
      });
    } catch (error) {
      removeTokenCookie();
      set({
        user: null,
        isAuthenticated: false,
      });
    }
  },

  /**
   * Narrow: is this account specifically a supplier?
   *
   * NOT the "may they use this portal?" test — cabin manufacturers are a
   * separate role that belongs here too, and using this to gate the portal
   * locked them out of the login page, the root redirect and the dashboard.
   * For access, use canAccessDashboard(); this is only for telling the two
   * audiences apart once they are already in.
   */
  isTrader: () => {
    const { user } = get();
    return user?.role === "TRADER";
  },

  /** Counterpart of isTrader(); same caveat — distinguishes, does not admit. */
  isCabinManufacturer: () => {
    const { user } = get();
    return user?.role === "CABIN_MANUFACTURER";
  },

  /** The portal-access rule. Single source of truth: lib/portal-access.ts. */
  canAccessDashboard: () => canUsePortal(get().user?.role),
}));
