"use client";

import axios from "axios";
import { create } from "zustand";
import { User, AuthResponse } from "../types";
import { canUsePortal, type PortalRole } from "../portal-access";
import { ACTIVE_BUSINESS_KEY, pickActiveBusiness, portalRoleFor } from "../member-access";
import type { MemberBusiness } from "../types/business";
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
  /**
   * Team members (SALES / ACCOUNTS) keep a CUSTOMER account and enter through
   * an ACTIVE membership: the businesses they may act for (most recent first)
   * and the one they act for now. Empty / null for owners.
   */
  memberships: MemberBusiness[];
  activeBusiness: MemberBusiness | null;
  /** Switch the business a member acts for (persists the choice). */
  setActiveBusiness: (id: string) => void;
  /** Audience whose pages to show: the account role, or the member's business. */
  portalRole: () => PortalRole | null;
}

function readStoredBusinessId(): string | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage.getItem(ACTIVE_BUSINESS_KEY);
  } catch {
    return null;
  }
}

function storeBusinessId(id: string | null) {
  try {
    if (typeof window === "undefined") return;
    if (id) window.localStorage.setItem(ACTIVE_BUSINESS_KEY, id);
    else window.localStorage.removeItem(ACTIVE_BUSINESS_KEY);
  } catch {
    /* private mode: the choice just isn't remembered */
  }
}

/** Membership state for a signed-in user; owners never send X-Business-Id. */
async function membershipsFor(user: User | null, fromSignIn?: MemberBusiness[]): Promise<Pick<AuthState, "memberships" | "activeBusiness">> {
  if (!user || canUsePortal(user.role)) {
    apiClient.setBusinessId(null);
    return { memberships: [], activeBusiness: null };
  }
  let memberships = (fromSignIn ?? []).filter((m) => m.via === "MEMBER");
  if (!fromSignIn) memberships = await apiClient.getBusinessAccess().catch(() => []);
  const activeBusiness = pickActiveBusiness(memberships, readStoredBusinessId());
  apiClient.setBusinessId(activeBusiness?.id ?? null);
  return { memberships, activeBusiness };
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
  memberships: [],
  activeBusiness: null,

  login: async (email: string, password: string) => {
    set({ isLoading: true });
    try {
      const response = (await apiClient.login({
        email,
        password,
      })) as AuthResponse;

      const userData: User = response.user;
      const access = await membershipsFor(userData);

      set({
        user: userData,
        isAuthenticated: true,
        ...access,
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
      const access = await membershipsFor(response.user, response.memberships);
      set({ user: response.user, isAuthenticated: true, ...access, isLoading: false });
    } catch (error) {
      set({ isLoading: false });
      throw error;
    }
  },

  logout: async () => {
    set({
      user: null,
      isAuthenticated: false,
      memberships: [],
      activeBusiness: null,
    });
    apiClient.setBusinessId(null);
    // The httpOnly session cookie lives on the API host; only the server can
    // clear it, so wait for the answer instead of firing and forgetting.
    return endServerSession();
  },

  checkAuth: async () => {
    try {
      const user = await apiClient.getCurrentUser();
      const access = await membershipsFor(user);
      set({
        user,
        isAuthenticated: true,
        ...access,
      });
    } catch {
      apiClient.setBusinessId(null);
      set({
        user: null,
        isAuthenticated: false,
        memberships: [],
        activeBusiness: null,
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

  /**
   * The portal-access rule: a portal account (lib/portal-access.ts), or an
   * ACTIVE team member of a business (lib/member-access.ts).
   */
  canAccessDashboard: () => portalRoleFor(get().user?.role, get().activeBusiness) !== null,

  portalRole: () => portalRoleFor(get().user?.role, get().activeBusiness),

  setActiveBusiness: (id) => {
    const next = get().memberships.find((m) => m.id === id);
    if (!next) return;
    storeBusinessId(next.id);
    apiClient.setBusinessId(next.id);
    set({ activeBusiness: next });
  },
}));
