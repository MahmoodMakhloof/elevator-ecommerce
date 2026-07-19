"use client";

import axios from "axios";
import { create } from "zustand";
import { apiClient } from "@/lib/api/client";
import { useCartStore } from "@/lib/store/cart.store";
import { removeTokenCookie } from "@/lib/auth-cookie";
import type { AuthResponse, User } from "@/lib/types";

interface AuthState {
  user: User | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (data: {
    name: string;
    email: string;
    password: string;
    phone: string;
  }) => Promise<void>;
  logout: () => void;
  fetchUser: () => Promise<void>;
  setUser: (user: User | null) => void;
}

export const useAuthStore = create<AuthState>()((set, get) => ({
  user: null,
  isLoading: false,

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
    removeTokenCookie();
    useCartStore.getState().clearCart();
    set({ user: null });
    // Best-effort backend logout to clear the httpOnly cookie server-side.
    apiClient.logout().catch(() => undefined);
  },

  fetchUser: async () => {
    try {
      const user = await apiClient.getCurrentUser();
      set({ user: user as User });
    } catch (err) {
      // Only treat genuine auth failures as a reason to log out (and clear the
      // cart). Transient errors (network blip, 5xx, backend restart) must not
      // destroy the session or the customer's cart.
      const isAuthError =
        axios.isAxiosError(err) &&
        [401, 403].includes(err.response?.status ?? 0);
      if (isAuthError) {
        get().logout();
      }
    }
  },

  setUser: (user) => set({ user }),
}));
