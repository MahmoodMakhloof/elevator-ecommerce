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
  logout: () => void;
  fetchUser: () => Promise<User | null>;
  setUser: (user: User | null) => void;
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

  logout: () => {
    useCartStore.getState().clearCart();
    set({ user: null, sessionState: "anonymous" });
    // Best-effort backend logout to clear the httpOnly cookie server-side.
    apiClient.logout().catch(() => undefined);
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
        get().logout();
        return null;
      }
      set({ sessionState: "unreachable" });
      return get().user;
    }
  },

  setUser: (user) =>
    set({ user, sessionState: user ? "authenticated" : "anonymous" }),
}));
