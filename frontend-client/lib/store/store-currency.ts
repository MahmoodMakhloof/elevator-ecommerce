"use client";

import { useEffect, useState } from "react";
import { apiClient } from "@/lib/api/client";
import { useStoreAvailability } from "@/lib/store/store-availability";

/**
 * The currency the parts store shows prices in: the currency of the customer's
 * country (geo_countries.currency via GET /geo/countries/:code/commerce), found
 * the same way as the store's availability — but ONLY where the store sells
 * (storeEnabled). Catalogue prices are the store country's prices (Egypt, EGP):
 * a visitor browsing from a country the store does not ship to must see them
 * labelled in that currency, never relabelled as their own (1,000 EGP shown as
 * «1,000 ر.س» would be a wrong price). EGP until known or when it cannot be read.
 */
export const DEFAULT_STORE_CURRENCY = "EGP";

const cache = new Map<string, string>();
let lastKnown = DEFAULT_STORE_CURRENCY;

/** The latest currency resolved in this tab, for code outside React (analytics in the cart store). */
export function currentStoreCurrency(): string {
  return lastKnown;
}
const inflight = new Map<string, Promise<string>>();

/** ISO 4217 from a commerce answer, or the fallback. Pure, exported for tests. */
export function currencyOfCommerce(commerce: { currency?: unknown } | null | undefined, fallback = DEFAULT_STORE_CURRENCY): string {
  const code = String(commerce?.currency ?? "").trim().toUpperCase();
  return /^[A-Z]{3}$/.test(code) ? code : fallback;
}

function load(code: string): Promise<string> {
  const key = code.toUpperCase();
  const hit = cache.get(key);
  if (hit) return Promise.resolve(hit);
  let p = inflight.get(key);
  if (!p) {
    p = apiClient
      .getCountryCommerce(key)
      .then((c) => {
        const cur = currencyOfCommerce(c);
        cache.set(key, cur);
        lastKnown = cur;
        return cur;
      })
      .catch(() => DEFAULT_STORE_CURRENCY)
      .finally(() => inflight.delete(key));
    inflight.set(key, p);
  }
  return p;
}

/** Whose currency the store shows: the customer's country only when the store sells there. Pure, exported for tests. */
export function storeCurrencyCountry(a: { available: boolean; countryCode: string | null }): string | null {
  return a.available && a.countryCode ? a.countryCode.toUpperCase() : null;
}

export function useStoreCurrency(): string {
  const availability = useStoreAvailability();
  const code = storeCurrencyCountry(availability);
  const [currency, setCurrency] = useState<string>(() => (code && cache.get(code)) || DEFAULT_STORE_CURRENCY);
  useEffect(() => {
    if (!code) {
      setCurrency(DEFAULT_STORE_CURRENCY);
      return;
    }
    let off = false;
    void load(code).then((c) => {
      if (!off) setCurrency(c);
    });
    return () => {
      off = true;
    };
  }, [code]);
  return currency;
}
