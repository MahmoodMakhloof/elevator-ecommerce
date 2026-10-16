"use client";

import axios from "axios";
import { create } from "zustand";
import { apiClient } from "@/lib/api/client";
import { useCartStore } from "@/lib/store/cart.store";
import type { AuthResponse, User } from "@/lib/types";

/**
 * What we know about the visitor's session.
 * - unknown:       not checked yet (first paint) — show neither login nor account
 * - authenticated: /auth/me returned a user
 * - anonymous:     /auth/me returned 401 — genuinely signed out
 * - unreachable:   the check failed for another reason (network, 5xx); the
 *                  session may well be fine, so nothing is torn down
 */
export type SessionState = "unknown" | "authenticated" | "anonymous" | "unreachable";

interface AuthState {
  user: User | null;
  isLoading: boolean;
  sessionState: SessionState;
  login: (email: string, password: string) => Promise<void>;
  register: (data: {
    name: string;
    email: string;
    password: string;
    phone: string;
  }) => Promise<void>;
  /**
   * Clears the local session immediately, then waits for the server to end
   * it. Resolves false when the server could not confirm (network error,
   * 5xx): the httpOnly session cookie may still be live, so callers should
   * tell the user. A 401 counts as success — there was no session to end.
   */
  logout: () => Promise<boolean>;
  fetchUser: () => Promise<User | null>;
  setUser: (user: User | null) => void;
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
  isLoading: false,
  sessionState: "unknown",

  login: async (email, password) => {
    set({ isLoading: true });
    try {
      const data: AuthResponse = await apiClient.login({ email, password });
      // Don't leak a previous user's cart into this account
      const previousUserId = get().user?.id;
      if (previousUserId && previousUserId !== data.user?.id) {
        useCartStore.getState().clearCart();
      }
      set({ user: data.user });
      await get().fetchUser();
    } finally {
      set({ isLoading: false });
    }
  },

  register: async (payload) => {
    set({ isLoading: true });
    try {
      const data: AuthResponse = await apiClient.register(payload);
      const previousUserId = get().user?.id;
      if (previousUserId && previousUserId !== data.user?.id) {
        useCartStore.getState().clearCart();
      }
      set({ user: data.user });
      await get().fetchUser();
    } finally {
      set({ isLoading: false });
    }
  },

  logout: async () => {
    useCartStore.getState().clearCart();
    set({ user: null, sessionState: "anonymous" });
    // The httpOnly session cookie lives on the API host; only the server can
    // clear it, so wait for the answer instead of firing and forgetting.
    return endServerSession();
  },

  fetchUser: async () => {
    try {
      const user = (await apiClient.getCurrentUser()) as User;
      set({ user, sessionState: "authenticated" });
      return user;
    } catch (err) {
      // Only a 401 means the session is gone. A 403 is a permission answer on
      // a valid session, and anything else (network blip, 5xx, deploy restart)
      // says nothing about it — logging out on those is what kept signing
      // customers out "on their own".
      const status = axios.isAxiosError(err) ? err.response?.status : undefined;
      if (status === 401) {
        // A session that ended on this page logs out (and clears that
        // account's cart). A visitor who was never signed in is simply
        // anonymous: wiping their cart here emptied every guest cart on
        // each page load.
        if (get().user) {
          void get().logout();
        } else {
          set({ sessionState: "anonymous" });
          void endServerSession(); // still drop a dead session cookie
        }
        return null;
      }
      set({ sessionState: "unreachable" });
      return get().user;
    }
  },

  setUser: (user) =>
    set({ user, sessionState: user ? "authenticated" : "anonymous" }),
}));
