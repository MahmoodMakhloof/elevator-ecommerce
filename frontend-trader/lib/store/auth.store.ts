"use client";

import axios from "axios";
import { create } from "zustand";
import { User, AuthResponse } from "../types";
import { canUsePortal } from "../portal-access";
import { apiClient } from "@/lib/api/client";

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  /** Phone + WhatsApp code (same sign-in as the business app). */
  loginWithPhone: (input: { phone: string; countryCode: string; code: string; locale?: string }) => Promise<void>;
  /**
   * Clears the local session immediately, then waits for the server to end
   * it. Resolves false when the server could not confirm (network error,
   * 5xx): the httpOnly session cookie may still be live, so callers should
   * tell the user. A 401 counts as success — there was no session to end.
   */
  logout: () => Promise<boolean>;
  checkAuth: () => Promise<void>;
  isTrader: () => boolean;
  isCabinManufacturer: () => boolean;
  canAccessDashboard: () => boolean;
}

/**
 * Ask the API to end the session. True when it did, or when there was no
 * session to end (401); false when the answer never came back usable.
 */
async function endServerSession(): Promise<boolean> {
  try {
    await apiClient.logout();
    return true;
  } catch (err) {
    return axios.isAxiosError(err) && err.response?.status === 401;
  }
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

  loginWithPhone: async (input) => {
    set({ isLoading: true });
    try {
      const response = await apiClient.verifyPhoneOtp(input);
      set({ user: response.user, isAuthenticated: true, isLoading: false });
    } catch (error) {
      set({ isLoading: false });
      throw error;
    }
  },

  logout: async () => {
    set({
      user: null,
      isAuthenticated: false,
    });
    // The httpOnly session cookie lives on the API host; only the server can
    // clear it, so wait for the answer instead of firing and forgetting.
    return endServerSession();
  },

  checkAuth: async () => {
    try {
      const user = await apiClient.getCurrentUser();
      set({
        user,
        isAuthenticated: true,
      });
    } catch {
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
