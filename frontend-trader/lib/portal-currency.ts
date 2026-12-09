"use client";

/**
 * The currency the portal shows money in: the currency of the signed-in
 * business's country (geo_countries.currency, GET /geo/countries/:code/commerce).
 * EGP until it is known or when it cannot be read (the Egypt country value, not
 * a hard-wired one). Money formatting reads it through getPortalCurrency() so
 * helpers outside React follow it too; <Money /> and pages subscribe with
 * usePortalCurrency() so they re-render when it resolves.
 */
import { useEffect } from "react";
import { create } from "zustand";

import { apiClient } from "@/lib/api/client";
import { useAuthStore } from "@/lib/store/auth.store";
import { currencyOfCommerce, setActiveCurrency } from "@/lib/utils";

const DEFAULT_PORTAL_CURRENCY = "EGP";

interface CurrencyState {
  currency: string;
  /** Country the currency was requested for. */
  country: string | null;
  load: (countryCode: string) => void;
}

const useCurrencyStore = create<CurrencyState>()((set, get) => ({
  currency: DEFAULT_PORTAL_CURRENCY,
  country: null,
  load: (countryCode) => {
    const code = countryCode.toUpperCase();
    if (get().country === code) return;
    set({ country: code });
    apiClient
      .getCountryCommerce(code)
      .then((c) => {
        if (get().country !== code) return;
        const currency = currencyOfCommerce(c);
        setActiveCurrency(currency);
        set({ currency });
      })
      .catch(() => undefined);
  },
}));

/** Current currency for code outside React (formatters). */
export function getPortalCurrency(): string {
  return useCurrencyStore.getState().currency;
}

/** The portal currency, loading it for the signed-in user's country; re-renders on change. */
export function usePortalCurrency(): string {
  const currency = useCurrencyStore((s) => s.currency);
  const load = useCurrencyStore((s) => s.load);
  const countryCode = useAuthStore((s) => (s.user as { countryCode?: string | null } | null)?.countryCode ?? null);
  useEffect(() => {
    if (countryCode) load(countryCode);
  }, [countryCode, load]);
  return currency;
}
