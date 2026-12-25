/**
 * Fault-code library (growth item 3): backend/src/fault-codes (public/fault-codes/*),
 * docs/FAULT_CODES.md. Reviewed codes only; exported from @montra/core as `faultCodesApi`.
 */
import type { FaultShape } from '../faults/reader';
import { http, isApiError } from './http';
import type { IsoDate } from './types';

export type FaultSourceType = 'MANUFACTURER_MANUAL' | 'VERIFIED_TECHNICIAN';

export interface FaultBrandRef {
  slug: string;
  name: string;
  nameAr: string | null;
  kind?: string;
}

export interface FaultModelRef {
  slug: string;
  name: string;
  /** The card as people call it («كارت كاس»). */
  nameAr?: string | null;
  version: string | null;
}

export interface FaultBrandSummary extends FaultBrandRef {
  models: Array<FaultModelRef & { codes: number; /** Codes shown as lit bars. */ shapes?: number }>;
}

export interface FaultSearchHit extends FaultShape {
  model: FaultModelRef;
  brand: FaultBrandRef;
  path: string;
}

export interface FaultCodeDetail extends FaultShape {
  causesAr: string[];
  causesEn: string[];
  checkStepsAr: string[];
  checkStepsEn: string[];
  source: { type: FaultSourceType; note: string; url: string | null };
  reviewedAt: IsoDate | null;
  model: FaultModelRef;
  brand: FaultBrandRef;
  /** Reviewed maintenance guides on the part the code names (Arabic). */
  guides?: Array<{ slug: string; titleAr: string; summaryAr: string; checksAr?: string[] }>;
  relatedItems: Array<{ id: string; slug: string | null; name: string; nameAr: string | null; categoryId: string }>;
  relatedCategories: Array<{ id: string; slug: string; name: string; nameAr: string | null }>;
  siblings: FaultShape[];
}

const seg = (s: string) => encodeURIComponent(s);

/** Every brand with its cards; the number of codes says which card to open first. */
export const listFaultBrands = (signal?: AbortSignal) => http.get<FaultBrandSummary[]>('/public/fault-codes', undefined, { signal }).then((r) => r ?? []);

/** All the codes of one card, with the bars each one lights. */
export const listFaultCodes = (brand: string, model: string, signal?: AbortSignal) =>
  http.get<{ codes: FaultShape[] }>(`/public/fault-codes/${seg(brand)}/${seg(model)}`, undefined, { signal }).then((r) => r.codes ?? []);

export const searchFaultCodes = (q: string, signal?: AbortSignal) =>
  http
    .get<{ q: string; results: FaultSearchHit[] }>('/public/fault-codes/search', { q }, { signal })
    .then((r) => r.results ?? []);

/** The codes that lead to a maintenance guide, card by card. */
export const listCodesByGuide = (slug: string, signal?: AbortSignal) =>
  http.get<{ boards: Array<{ brand: FaultBrandRef; model: FaultModelRef; codes: FaultShape[] }> }>(`/public/fault-codes/by-guide/${seg(slug)}`, undefined, { signal }).then((r) => r.boards ?? []);

/** The code page's data, or null when it is not (or no longer) published. */
export const getFaultCode = (brand: string, model: string, code: string, signal?: AbortSignal): Promise<FaultCodeDetail | null> =>
  http.get<FaultCodeDetail>(`/public/fault-codes/${seg(brand)}/${seg(model)}/${seg(code)}`, undefined, { signal }).catch((err: unknown) => {
    if (isApiError(err) && err.status === 404) return null;
    throw err;
  });
