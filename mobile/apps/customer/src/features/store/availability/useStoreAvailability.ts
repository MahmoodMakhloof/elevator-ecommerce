/**
 * Is the parts store available where this customer gets delivery?
 *
 * The store (catalogue checkout, payments, shipping) ships only to store
 * countries (backend geo_countries.storeEnabled — Egypt today). The catalogue
 * stays browsable everywhere; purchase actions (add to cart, checkout, quote)
 * are hidden elsewhere and the open market is offered instead. The API
 * refuses checkout outside store countries anyway (STORE_NOT_AVAILABLE).
 *
 * Country, in order: the default delivery country chosen in Settings (the
 * same device key the request form remembers), the account country, then
 * the device/IP guess. Unknown → available: never block on a guess.
 */

import { useEffect, useState } from 'react';
import { detectCountry, getCountries, storeApi, useSession } from '@montra/core';
import { getLastCountry } from '../../market/storage';

export interface StoreAvailability {
  available: boolean;
  countryCode: string | null;
  ready: boolean;
}

async function resolve(accountCountry: string | null): Promise<StoreAvailability> {
  // Same order as the web storefront: account country, then the last
  // open-market delivery country, then the detected one.
  let code: string | null = accountCountry;
  if (!code) code = await getLastCountry().catch(() => null);
  if (!code) code = (await detectCountry().catch(() => null))?.detected ?? null;
  const list = await getCountries(true).catch(() => []);
  return { available: storeApi.storeAvailableIn(code, list), countryCode: code, ready: true };
}

/** Every product card asks: one answer serves the whole screen, then expires (the country can change in Settings). */
const SHARE_MS = 10_000;
let shared: { country: string | null; at: number; answer: Promise<StoreAvailability> } | null = null;

export function useStoreAvailability(): StoreAvailability {
  const accountCountry = useSession((s) => s.user?.countryCode ?? null);
  const [state, setState] = useState<StoreAvailability>({ available: true, countryCode: null, ready: false });

  useEffect(() => {
    let off = false;
    if (!shared || shared.country !== accountCountry || Date.now() - shared.at > SHARE_MS) {
      shared = { country: accountCountry, at: Date.now(), answer: resolve(accountCountry) };
    }
    void shared.answer.then((value) => {
      if (!off) setState(value);
    });
    return () => {
      off = true;
    };
  }, [accountCountry]);

  return state;
}
