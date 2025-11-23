"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { User, AuthResponse } from "../types";
import { apiClient } from "@/lib/api/client";

interface AuthState {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  registerTrader: (data: {
    name: string;
    email: string;
    password: string;
    phone: string;
    companyName: string;
    description?: string;
    commercialRecord?: string;
    taxId?: string;
    address?: string;
    city?: string;
    governorate?: string;
  }) => Promise<void>;
  logout: () => void;
  checkAuth: () => Promise<void>;
  isTrader: () => boolean;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      token: null,
      isAuthenticated: false,
      isLoading: false,

      login: async (email: string, password: string) => {
        set({ isLoading: true });
        try {
          const response = (await apiClient.login({
            email,
            password,
          })) as AuthResponse;

          const userData: User = {
            id: response.id,
            email: response.email,
            name: response.name,
            phone: (response as any).phone || "",
            role: response.role,
            createdAt: "",
            updatedAt: "",
          };

          // Save to localStorage for API client
          if (typeof window !== "undefined") {
            localStorage.setItem("token", response.token);
          }

          set({
            user: userData,
            token: response.token,
            isAuthenticated: true,
            isLoading: false,
          });
        } catch (error) {
          set({ isLoading: false });
          throw error;
        }
      },

      registerTrader: async (data) => {
        set({ isLoading: true });
        try {
          const response = (await apiClient.registerTrader(data)) as AuthResponse;

          const userData: User = {
            id: response.id,
            email: response.email,
            name: response.name,
            phone: data.phone,
            role: response.role,
            createdAt: "",
            updatedAt: "",
          };

          // Save to localStorage for API client
          if (typeof window !== "undefined") {
            localStorage.setItem("token", response.token);
          }

          set({
            user: userData,
            token: response.token,
            isAuthenticated: true,
            isLoading: false,
          });
        } catch (error) {
          set({ isLoading: false });
          throw error;
        }
      },

      logout: () => {
        if (typeof window !== "undefined") {
          localStorage.removeItem("token");
        }
        set({
          user: null,
          token: null,
          isAuthenticated: false,
        });
      },

      checkAuth: async () => {
        // First check if we have token in state (from persist)
        const { token: stateToken } = get();
        let token = stateToken;

        // If no token in state, check localStorage
        if (!token && typeof window !== "undefined") {
          token = localStorage.getItem("token");
        }

        if (!token) {
          set({
            user: null,
            token: null,
            isAuthenticated: false,
          });
          return;
        }

        // Ensure token is in localStorage for API client
        if (typeof window !== "undefined" && token !== localStorage.getItem("token")) {
          localStorage.setItem("token", token);
        }

        try {
          const user = await apiClient.getCurrentUser();
          set({
            user,
            token,
            isAuthenticated: true,
          });
        } catch (error) {
          // Token is invalid, clear everything
          if (typeof window !== "undefined") {
            localStorage.removeItem("token");
          }
          set({
            user: null,
            token: null,
            isAuthenticated: false,
          });
        }
      },

      isTrader: () => {
        const { user } = get();
        return user?.role === "TRADER";
      },
    }),
    {
      name: "auth-storage",
      storage: createJSONStorage(() => (typeof window !== "undefined" ? localStorage : undefined) as Storage),
      partialize: (state) => ({
        user: state.user,
        token: state.token,
        isAuthenticated: state.isAuthenticated,
      }),
      onRehydrateStorage: () => (state) => {
        // Sync token to localStorage when rehydrating
        if (state?.token && typeof window !== "undefined") {
          localStorage.setItem("token", state.token);
        }
      },
    }
  )
);

