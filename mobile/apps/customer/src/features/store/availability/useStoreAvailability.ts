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

export function useStoreAvailability(): StoreAvailability {
  const accountCountry = useSession((s) => s.user?.countryCode ?? null);
  const [state, setState] = useState<StoreAvailability>({ available: true, countryCode: null, ready: false });

  useEffect(() => {
    let off = false;
    (async () => {
      // Same order as the web storefront: account country, then the last
      // open-market delivery country, then the detected one.
      let code: string | null = accountCountry;
      if (!code) code = await getLastCountry().catch(() => null);
      if (!code) code = (await detectCountry().catch(() => null))?.detected ?? null;
      const list = await getCountries(true).catch(() => []);
      if (!off) setState({ available: storeApi.storeAvailableIn(code, list), countryCode: code, ready: true });
    })();
    return () => {
      off = true;
    };
  }, [accountCountry]);

  return state;
}
