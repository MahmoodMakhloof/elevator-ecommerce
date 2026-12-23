"use client";

import axios from "axios";
import { create } from "zustand";
import { withRealName } from "@/lib/account/name";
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
  /** `user.name` is the person's own name, "" while there is none (lib/account/name). */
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

/**
 * This browser has held a session before. The session cookie is httpOnly, so
 * the page cannot see it; this flag is the only hint that a 401 may come from
 * a dead cookie worth clearing, rather than from a visitor who never signed in
 * (whose every page load used to POST /auth/logout for nothing).
 */
const SEEN_KEY = "montra.session-seen";
const sessionSeen = {
  get: (): boolean => {
    try {
      return typeof localStorage !== "undefined" && localStorage.getItem(SEEN_KEY) === "1";
    } catch {
      return false;
    }
  },
  set: (on: boolean) => {
    try {
      if (typeof localStorage === "undefined") return;
      if (on) localStorage.setItem(SEEN_KEY, "1");
      else localStorage.removeItem(SEEN_KEY);
    } catch {
      /* storage unavailable */
    }
  },
};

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
      set({ user: withRealName(data.user) });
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
      set({ user: withRealName(data.user) });
      await get().fetchUser();
    } finally {
      set({ isLoading: false });
    }
  },

  logout: async () => {
    useCartStore.getState().clearCart();
    set({ user: null, sessionState: "anonymous" });
    sessionSeen.set(false);
    // The httpOnly session cookie lives on the API host; only the server can
    // clear it, so wait for the answer instead of firing and forgetting.
    return endServerSession();
  },

  fetchUser: async () => {
    try {
      const user = withRealName((await apiClient.getCurrentUser()) as User);
      set({ user, sessionState: "authenticated" });
      sessionSeen.set(true);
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
          // Drop a dead session cookie, but only if this browser ever had a session.
          if (sessionSeen.get()) {
            sessionSeen.set(false);
            void endServerSession();
          }
        }
        return null;
      }
      set({ sessionState: "unreachable" });
      return get().user;
    }
  },

  setUser: (user) => {
    if (user) sessionSeen.set(true);
    set({ user: withRealName(user), sessionState: user ? "authenticated" : "anonymous" });
  },
}));
