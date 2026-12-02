"use client";

import { useEffect, useState } from "react";
import { apiClient } from "@/lib/api/client";
import { useAuthStore } from "@/lib/store/auth.store";

/**
 * Is the parts store (cart → checkout) available where this customer gets
 * delivery? The store ships only to countries with `storeEnabled` (Egypt for
 * now, backend geo_countries.storeEnabled); everywhere else the open market
 * is the way to buy. The backend refuses checkout outside store countries
 * (geo/store-countries.ts) — this only hides purchase actions in time.
 *
 * The country is the customer's choice, in this order: their account country,
 * the delivery country of their last open-market request (same key as
 * components/market/CountryRegionPicker.tsx), then the visitor's detected
 * country. Unknown → available (never block on a guess we cannot make).
 */

const LAST_COUNTRY_KEY = "montra.market.country";

interface StoreCountry {
  code: string;
  storeEnabled?: boolean;
}

export interface StoreAvailability {
  /** false only when we know the country and the store does not ship there. */
  available: boolean;
  countryCode: string | null;
  ready: boolean;
}

let countriesPromise: Promise<StoreCountry[]> | null = null;
let detectPromise: Promise<string | null> | null = null;

function countries(): Promise<StoreCountry[]> {
  countriesPromise ??= apiClient
    .getCountries(true)
    .then((list) => list as unknown as StoreCountry[])
    .catch(() => {
      countriesPromise = null;
      return [];
    });
  return countriesPromise;
}

function detected(): Promise<string | null> {
  detectPromise ??= apiClient
    .detectCountry()
    .then((g) => g?.detected ?? null)
    .catch(() => null);
  return detectPromise;
}

/** Pure decision, exported for tests. */
export function storeAvailableIn(code: string | null, list: StoreCountry[]): boolean {
  if (!code) return true;
  const row = list.find((c) => c.code === code.toUpperCase());
  // A country Montra does not list at all (e.g. a visitor abroad): unknown.
  if (!row) return true;
  // Older APIs without the field: the store is Egypt-only.
  return row.storeEnabled ?? row.code === "EG";
}

export function useStoreAvailability(): StoreAvailability {
  const userCountry = useAuthStore((s) => (s.user as { countryCode?: string | null } | null)?.countryCode ?? null);
  const [state, setState] = useState<StoreAvailability>({ available: true, countryCode: null, ready: false });

  useEffect(() => {
    let off = false;
    (async () => {
      let code = userCountry;
      if (!code) {
        try {
          code = localStorage.getItem(LAST_COUNTRY_KEY);
        } catch {
          code = null;
        }
      }
      if (!code) code = await detected();
      const list = await countries();
      if (!off) setState({ available: storeAvailableIn(code, list), countryCode: code, ready: true });
    })();
    return () => {
      off = true;
    };
  }, [userCountry]);

  return state;
}
