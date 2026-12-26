"use client";

/**
 * USED-MARKET — the storefront's side of the shared used-market web module
 * (components/used/*, lib/used/api.ts are the same files in frontend-trader;
 * only this adapter differs): API session, routes, toasts, sign-in.
 */

import axios from "axios";
import { toast } from "sonner";
import { useI18n } from "@/lib/i18n";
import { useAuthStore } from "@/lib/store/auth.store";
import { trackLead } from "@/lib/analytics/track";

const API_URL =
  (typeof window === "undefined" ? process.env.API_URL : null) || process.env.NEXT_PUBLIC_API_URL || "http://localhost:4422/api/v1";

/** Own axios instance with the storefront session (cookie + X-Montra-App: client). */
export const usedHttp = axios.create({
  baseURL: API_URL,
  timeout: 60_000,
  withCredentials: true,
  headers: { "Content-Type": "application/json", "X-Montra-App": "client" },
});

// Asking for a seller's number is this market's request; counted here because the calls themselves are shared with the trader portal.
usedHttp.interceptors.response.use((res) => {
  if (res.config.method === "post" && /\/listings\/[^/]+\/contact$/.test(res.config.url ?? "")) trackLead("contact");
  return res;
});

export const API_BASE = API_URL;

/** Latin city spellings shown in Arabic on Arabic screens (T-30). */
export { localizeCity } from "@/lib/i18n/labels";

/** Where the used-market pages live in this app. */
export const usedRoutes = {
  home: "/used",
  listing: (id: string) => `/used/${id}`,
  edit: (id: string) => `/used/new?id=${id}`,
  create: "/used/new",
  mine: "/used/mine",
  favorites: "/used/favorites",
  contacts: "/used/contacts",
  seller: (id: string) => `/used/seller/${id}`,
  wanted: "/used/wanted",
  wantedNew: "/used/wanted/new",
  wantedOne: (id: string) => `/used/wanted/${id}`,
};

/** Public storefront URL of a listing (share button). */
export const publicListingUrl = (id: string) => `${typeof window !== "undefined" ? window.location.origin : "https://montralift.com"}/used/${id}`;

export const notify = {
  ok: (m: string) => toast.success(m),
  err: (m: string) => toast.error(m),
};

export function useUsedLocale(): "ar" | "en" {
  const { locale } = useI18n();
  return locale === "en" ? "en" : "ar";
}

/** Signed-in state; guests browse, actions send them to sign in and back. */
export function useUsedSession() {
  const { user, sessionState } = useAuthStore();
  const signedIn = !!user;
  const requireSignIn = () => {
    if (signedIn) return true;
    if (typeof window !== "undefined") window.location.href = `/login?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}`;
    return false;
  };
  return { userId: (user as { id?: string } | null)?.id ?? null, signedIn, loading: sessionState === "unknown", requireSignIn, countryCode: (user as { countryCode?: string } | null)?.countryCode ?? null };
}
