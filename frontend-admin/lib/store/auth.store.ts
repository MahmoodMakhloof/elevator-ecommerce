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
  logout: () => void;
  checkAuth: () => Promise<void>;
  isAdmin: () => boolean;
  isSuperAdmin: () => boolean;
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

      const userData: User = {
        id: response.user.id,
        email: response.user.email,
        name: response.user.name,
        phone: response.user.phone || "",
        role: response.user.role,
        // Dropping this on login would hide the danger zone until the next
        // checkAuth, which reads like the privilege was never granted.
        isSuperAdmin: response.user.isSuperAdmin ?? false,
        createdAt: "",
        updatedAt: "",
      };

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

  isAdmin: () => {
    const { user } = get();
    return user?.role === "ADMIN";
  },

  // Mirrors SuperAdminGuard on the server: both the role and the flag. This
  // only hides UI — the server is what actually refuses the request.
  isSuperAdmin: () => {
    const { user } = get();
    return user?.role === "ADMIN" && user?.isSuperAdmin === true;
  },
}));
