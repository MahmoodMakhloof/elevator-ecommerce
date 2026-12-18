"use client";

/**
 * USED-MARKET — the trader portal's side of the shared used-market web module
 * (components/used/*, lib/used/{api,types,asset}.ts are the same files in
 * frontend-client; only this adapter differs). Traders and factories sell
 * used/surplus stock, answer «مطلوب» ads, and can buy too. Pages live under
 * /dashboard/used; public share links point to the storefront.
 */

import axios from "axios";
import { toast } from "react-hot-toast";
import { useI18n } from "@/lib/i18n";
import { useAuthStore } from "@/lib/store/auth.store";

const API_URL =
  (typeof window === "undefined" ? process.env.API_URL : null) || process.env.NEXT_PUBLIC_API_URL || "http://localhost:4422/api/v1";

/** Own axios instance with the trader-portal session (cookie + X-Montra-App: trader). */
export const usedHttp = axios.create({
  baseURL: API_URL,
  timeout: 60_000,
  withCredentials: true,
  headers: { "Content-Type": "application/json", "X-Montra-App": "trader" },
});

export const API_BASE = API_URL;

/** Latin city spellings shown in Arabic on Arabic screens (T-30). */
export { localizeCity } from "@/lib/localize-city";

const B = "/dashboard/used";
export const usedRoutes = {
  home: B,
  listing: (id: string) => `${B}/${id}`,
  edit: (id: string) => `${B}/new?id=${id}`,
  create: `${B}/new`,
  mine: `${B}/mine`,
  favorites: `${B}/favorites`,
  contacts: `${B}/contacts`,
  seller: (id: string) => `${B}/seller/${id}`,
  wanted: `${B}/wanted`,
  wantedNew: `${B}/wanted/new`,
  wantedOne: (id: string) => `${B}/wanted/${id}`,
};

const STOREFRONT = (process.env.NEXT_PUBLIC_CLIENT_URL || "https://montralift.com").replace(/\/+$/, "");
/** The public storefront page of a listing (share button). */
export const publicListingUrl = (id: string) => `${STOREFRONT}/used/${id}`;

export const notify = {
  ok: (m: string) => toast.success(m),
  err: (m: string) => toast.error(m),
};

export function useUsedLocale(): "ar" | "en" {
  const { locale } = useI18n();
  return locale === "en" ? "en" : "ar";
}

/** The portal is always signed in (the dashboard layout guards it). */
export function useUsedSession() {
  const { user, isAuthenticated, isLoading } = useAuthStore();
  return {
    userId: (user as { id?: string } | null)?.id ?? null,
    signedIn: isAuthenticated,
    loading: isLoading,
    requireSignIn: () => isAuthenticated,
    countryCode: (user as { countryCode?: string } | null)?.countryCode ?? null,
  };
}
