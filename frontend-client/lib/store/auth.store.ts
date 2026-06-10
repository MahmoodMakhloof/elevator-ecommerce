"use client";

import axios from "axios";
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { apiClient } from "@/lib/api/client";
import { useCartStore } from "@/lib/store/cart.store";
import type { AuthResponse, User } from "@/lib/types";

interface AuthState {
  user: User | null;
  token: string | null;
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

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      token: null,
      isLoading: false,

      login: async (email, password) => {
        set({ isLoading: true });
        try {
          const data: AuthResponse = await apiClient.login({ email, password });
          if (typeof window !== "undefined") {
            localStorage.setItem("token", data.token);
          }
          // Don't leak a previous user's cart into this account
          const previousUserId = get().user?.id;
          if (previousUserId && previousUserId !== data.user?.id) {
            useCartStore.getState().clearCart();
          }
          set({ user: data.user, token: data.token });
          await get().fetchUser();
        } finally {
          set({ isLoading: false });
        }
      },

      register: async (payload) => {
        set({ isLoading: true });
        try {
          const data: AuthResponse = await apiClient.register(payload);
          if (typeof window !== "undefined") {
            localStorage.setItem("token", data.token);
          }
          // Don't leak a previous user's cart into this account
          const previousUserId = get().user?.id;
          if (previousUserId && previousUserId !== data.user?.id) {
            useCartStore.getState().clearCart();
          }
          set({ user: data.user, token: data.token });
          await get().fetchUser();
        } finally {
          set({ isLoading: false });
        }
      },

      logout: () => {
        if (typeof window !== "undefined") {
          localStorage.removeItem("token");
        }
        useCartStore.getState().clearCart();
        set({ user: null, token: null });
      },

      fetchUser: async () => {
        const { token } = get();
        if (!token) return;
        try {
          const user = await apiClient.getCurrentUser();
          set({ user: user as User });
        } catch (err) {
          // Only treat genuine auth failures as a reason to log out (and
          // clear the cart). Transient errors (network blip, 5xx, backend
          // restart) must not destroy the session or the customer's cart.
          // Note: the apiClient 401 interceptor already clears the token and
          // redirects to /login on expiry; this keeps store state coherent.
          const isAuthError =
            axios.isAxiosError(err) &&
            [401, 403].includes(err.response?.status ?? 0);
          if (isAuthError) {
            get().logout();
          }
        }
      },

      setUser: (user) => set({ user })
    }),
    {
      name: "auth-storage",
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        user: state.user,
        token: state.token
      })
    }
  )
);

