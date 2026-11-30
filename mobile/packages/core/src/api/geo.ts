/** Countries and regions (public). Backend: backend/src/geo/geo.controller.ts */

import { http } from './http';
import type { ProType } from './auth';

export interface Country {
  code: string;
  nameAr: string;
  nameEn: string;
  /** Without "+", e.g. "20". */
  dialCode: string;
  currency: string;
  /** Minor units: 3 for KWD/BHD/OMR/JOD, 0 for IQD, else 2. */
  currencyDecimals: number;
  isEnabled: boolean;
  /** The parts store ships here (backend geo_countries.storeEnabled; Egypt for now). */
  storeEnabled?: boolean;
  proDocs: Record<ProType, string[]>;
  translations?: Record<string, string> | null;
}

export interface Region {
  id: string;
  nameAr: string;
  nameEn: string;
  translations?: Record<string, string> | null;
}

export interface GeoDetection {
  /** Where the request seems to come from (any country). */
  detected: string | null;
  /** Pre-select this: detected if Montra serves it, else the first enabled one. */
  suggested: string | null;
}

/** `all: true` includes countries Montra does not serve yet (phone pickers). */
export function countries(all = false): Promise<Country[]> {
  return http.get('/geo/countries', all ? { all: true } : undefined, { auth: false });
}

export function regions(countryCode: string): Promise<Region[]> {
  return http.get(`/geo/countries/${encodeURIComponent(countryCode)}/regions`, undefined, { auth: false });
}

/** A hint only: the user always confirms the country. */
export function detect(): Promise<GeoDetection> {
  return http.get('/geo/detect', undefined, { auth: false });
}
