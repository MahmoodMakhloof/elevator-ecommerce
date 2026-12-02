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
  /** VAT % (store prices are VAT-inclusive). */
  vatRate?: number;
  /** Mobile national-number regex (no dial code, no trunk 0). */
  mobilePattern?: string | null;
  phoneMinLength?: number | null;
  phoneMaxLength?: number | null;
  /** Store checkout methods enabled here. */
  paymentMethods?: string[];
  defaultLocale?: string;
}

/** What price displays and checkout need from a country (GET /geo/countries/:code/commerce). */
export interface CountryCommerce {
  code: string;
  currency: string;
  currencyDecimals: number;
  vatRate: number;
  paymentMethods: string[];
  storeEnabled: boolean;
  defaultLocale: string;
}

/** A delivery zone: one per region the store ships to; `id` is what orders and coverage send. */
export interface DeliveryZone {
  id: string;
  regionId: string | null;
  name: string;
  nameAr: string | null;
  countryCode: string;
  countryId: string;
  latitude: number;
  longitude: number;
  isActive: boolean;
  ordersEnabled: boolean;
}

export interface Region {
  id: string;
  nameAr: string;
  nameEn: string;
  translations?: Record<string, string> | null;
  /** The store ships here (present on every region list). */
  ordersEnabled?: boolean;
  /** Delivery zone of the region, or null. */
  sectionId?: string | null;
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

/** `ordersEnabled: true` keeps only the regions the store ships to (checkout). */
export function regions(countryCode: string, opts: { ordersEnabled?: boolean } = {}): Promise<Region[]> {
  return http.get(
    `/geo/countries/${encodeURIComponent(countryCode)}/regions`,
    opts.ordersEnabled ? { ordersEnabled: 'true' } : undefined,
    { auth: false },
  );
}

export function commerce(countryCode: string): Promise<CountryCommerce> {
  return http.get(`/geo/countries/${encodeURIComponent(countryCode)}/commerce`, undefined, { auth: false });
}

export function deliveryZones(opts: { country?: string; ordersEnabled?: boolean } = {}, signal?: AbortSignal): Promise<DeliveryZone[]> {
  return http.get(
    '/geo/delivery-zones',
    { ...(opts.country ? { country: opts.country } : {}), ...(opts.ordersEnabled ? { ordersEnabled: 'true' } : {}) },
    { signal, auth: false },
  );
}

/** A hint only: the user always confirms the country. */
export function detect(): Promise<GeoDetection> {
  return http.get('/geo/detect', undefined, { auth: false });
}
