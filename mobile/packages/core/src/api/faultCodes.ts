/**
 * Fault-code library (growth item 3): backend/src/fault-codes (public/fault-codes/*),
 * docs/FAULT_CODES.md. Reviewed codes only; exported from @montra/core as `faultCodesApi`.
 */
import { http, isApiError } from './http';
import type { IsoDate } from './types';

export type FaultSourceType = 'MANUFACTURER_MANUAL' | 'VERIFIED_TECHNICIAN';

export interface FaultSearchHit {
  code: string;
  codeSlug: string;
  meaningAr: string;
  meaningEn: string | null;
  model: { slug: string; name: string; version: string | null };
  brand: { slug: string; name: string; nameAr: string | null };
  path: string;
}

export interface FaultCodeDetail {
  code: string;
  codeSlug: string;
  meaningAr: string;
  meaningEn: string | null;
  causesAr: string[];
  causesEn: string[];
  checkStepsAr: string[];
  checkStepsEn: string[];
  source: { type: FaultSourceType; note: string; url: string | null };
  reviewedAt: IsoDate | null;
  model: { slug: string; name: string; version: string | null };
  brand: { slug: string; name: string; nameAr: string | null; kind: string };
  relatedItems: Array<{ id: string; slug: string | null; name: string; nameAr: string | null; categoryId: string }>;
  relatedCategories: Array<{ id: string; slug: string; name: string; nameAr: string | null }>;
  siblings: Array<{ code: string; codeSlug: string }>;
}

const seg = (s: string) => encodeURIComponent(s);

export const searchFaultCodes = (q: string, signal?: AbortSignal) =>
  http
    .get<{ q: string; results: FaultSearchHit[] }>('/public/fault-codes/search', { q }, { signal })
    .then((r) => r.results ?? []);

/** The code page's data, or null when it is not (or no longer) published. */
export const getFaultCode = (brand: string, model: string, code: string, signal?: AbortSignal): Promise<FaultCodeDetail | null> =>
  http.get<FaultCodeDetail>(`/public/fault-codes/${seg(brand)}/${seg(model)}/${seg(code)}`, undefined, { signal }).catch((err: unknown) => {
    if (isApiError(err) && err.status === 404) return null;
    throw err;
  });
