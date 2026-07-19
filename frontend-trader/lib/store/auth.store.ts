"use client";

import { create } from "zustand";
import { User, AuthResponse } from "../types";
import { apiClient } from "@/lib/api/client";
import { removeTokenCookie } from "@/lib/auth-cookie";

interface AuthState {
  user: User | null;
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

  registerTrader: async (data) => {
    set({ isLoading: true });
    try {
      const response = (await apiClient.registerTrader(
        data
      )) as AuthResponse;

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

  isTrader: () => {
    const { user } = get();
    return user?.role === "TRADER";
  },

  isCabinManufacturer: () => {
    const { user } = get();
    return user?.role === "CABIN_MANUFACTURER";
  },

  canAccessDashboard: () => {
    const role = get().user?.role;
    return role === "TRADER" || role === "CABIN_MANUFACTURER";
  },
}));
