"use client";

import axios from "axios";
import { create } from "zustand";
import { User, AuthResponse } from "../types";
import { apiClient, TotpChallenge } from "@/lib/api/client";

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  /**
   * Resolves `{ requiresTotp, challengeToken }` when this admin has two-factor
   * (no session yet: finish with `completeTotpLogin`), otherwise `null` once signed in.
   */
  login: (email: string, password: string) => Promise<TotpChallenge | null>;
  /** Login step 2: the authenticator code OR a recovery code. */
  completeTotpLogin: (challengeToken: string, input: { code?: string; recoveryCode?: string }) => Promise<void>;
  /**
   * Clears the local session immediately, then waits for the server to end
   * it. Resolves false when the server could not confirm (network error,
   * 5xx): the httpOnly session cookie may still be live, so callers should
   * tell the user. A 401 counts as success — there was no session to end.
   */
  logout: () => Promise<boolean>;
  checkAuth: () => Promise<void>;
  isAdmin: () => boolean;
  isSuperAdmin: () => boolean;
  /** ADMIN or FINANCE: may sign in; FINANCE sees only the finance pages (nav-config `finance`). */
  isStaff: () => boolean;
  /** The signed-in staff role, for nav filtering (FINANCE or ADMIN). */
  staffRole: () => "ADMIN" | "FINANCE";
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

function toUser(response: AuthResponse): User {
  return {
    id: response.user.id,
    email: response.user.email,
    name: response.user.name,
    phone: response.user.phone || "",
    role: response.user.role,
    // Dropping this on login would hide the danger zone until the next
    // checkAuth, which reads like the privilege was never granted.
    isSuperAdmin: response.user.isSuperAdmin ?? false,
    totpEnabledAt: response.user.totpEnabledAt ?? null,
    createdAt: "",
    updatedAt: "",
  };
}

export const useAuthStore = create<AuthState>()((set, get) => ({
  user: null,
  isAuthenticated: false,
  isLoading: false,

  login: async (email: string, password: string) => {
    set({ isLoading: true });
    try {
      const response = (await apiClient.login({ email, password })) as AuthResponse | TotpChallenge;
      if ("requiresTotp" in response) {
        set({ isLoading: false });
        return response;
      }
      set({ user: toUser(response), isAuthenticated: true, isLoading: false });
      return null;
    } catch (error) {
      set({ isLoading: false });
      throw error;
    }
  },

  completeTotpLogin: async (challengeToken, input) => {
    set({ isLoading: true });
    try {
      const response = (await apiClient.loginTotp({ challengeToken, ...input })) as AuthResponse;
      set({ user: toUser(response), isAuthenticated: true, isLoading: false });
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
    } catch (error) {
      set({
        user: null,
        isAuthenticated: false,
      });
    }
  },

  isAdmin: () => {
    const { user } = get();
    return user?.role === "ADMIN";
  },

  isStaff: () => {
    const { user } = get();
    return user?.role === "ADMIN" || user?.role === "FINANCE";
  },

  staffRole: () => (get().user?.role === "FINANCE" ? "FINANCE" : "ADMIN"),

  // Mirrors SuperAdminGuard on the server: both the role and the flag. This
  // only hides UI — the server is what actually refuses the request.
  isSuperAdmin: () => {
    const { user } = get();
    return user?.role === "ADMIN" && user?.isSuperAdmin === true;
  },
}));
