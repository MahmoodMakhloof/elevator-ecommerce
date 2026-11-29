/**
 * Countries / regions with an in-memory cache: they change rarely and are
 * needed by sign-in, request creation, settings and trader settings alike.
 */

import { useApi } from './useApi';
import * as geoApi from '../api/geo';
import type { Country, GeoDetection, Region } from '../api/geo';

const countriesCache = new Map<string, Promise<Country[]>>();
const regionsCache = new Map<string, Promise<Region[]>>();
let detectCache: Promise<GeoDetection> | null = null;

function cached<T>(map: Map<string, Promise<T>>, key: string, load: () => Promise<T>): Promise<T> {
  let p = map.get(key);
  if (!p) {
    p = load();
    // Do not cache failures: the next screen should try again.
    p.catch(() => map.delete(key));
    map.set(key, p);
  }
  return p;
}

export function getCountries(all = false): Promise<Country[]> {
  return cached(countriesCache, all ? 'all' : 'enabled', () => geoApi.countries(all));
}

export function getRegions(countryCode: string): Promise<Region[]> {
  return cached(regionsCache, countryCode.toUpperCase(), () => geoApi.regions(countryCode));
}

export function detectCountry(): Promise<GeoDetection> {
  if (!detectCache) {
    detectCache = geoApi.detect();
    detectCache.catch(() => {
      detectCache = null;
    });
  }
  return detectCache;
}

/** `all: true` for phone pickers (every Arab country), false for "where to deliver". */
export function useCountries(all = false) {
  return useApi(() => getCountries(all), [all]);
}

export function useRegions(countryCode: string | null | undefined) {
  return useApi(() => getRegions(countryCode ?? ''), [countryCode], { enabled: !!countryCode });
}
