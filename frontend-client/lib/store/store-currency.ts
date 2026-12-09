"use client";

import { useEffect, useState } from "react";
import { apiClient } from "@/lib/api/client";
import { useStoreAvailability } from "@/lib/store/store-availability";

/**
 * The currency the parts store shows prices in: the currency of the customer's
 * country (geo_countries.currency via GET /geo/countries/:code/commerce), found
 * the same way as the store's availability. EGP only until that is known or
 * when it cannot be read — it is the Egypt country value, not a hard-wired one.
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

export function useStoreCurrency(): string {
  const { countryCode } = useStoreAvailability();
  const [currency, setCurrency] = useState<string>(() => (countryCode && cache.get(countryCode.toUpperCase())) || DEFAULT_STORE_CURRENCY);
  useEffect(() => {
    if (!countryCode) return;
    let off = false;
    void load(countryCode).then((c) => {
      if (!off) setCurrency(c);
    });
    return () => {
      off = true;
    };
  }, [countryCode]);
  return currency;
}
