import "server-only";

/**
 * Server-side reads of the public fault-code library (backend
 * public/fault-codes/*, REVIEWED codes only). Same base-URL resolution and
 * revalidation as lib/blog/api.ts.
 */

const API_URL =
  (typeof window === "undefined" ? process.env.API_URL : null) ||
  process.env.NEXT_PUBLIC_API_URL ||
  "http://localhost:4422/api/v1";

const REVALIDATE = 300; // reviewed codes change rarely; a review surfaces within 5 minutes

async function apiGet<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${API_URL}${path}`, { next: { revalidate: REVALIDATE }, headers: { Accept: "application/json" } });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export type FaultSource = "MANUFACTURER_MANUAL" | "VERIFIED_TECHNICIAN";

export interface FaultBrandSummary {
  slug: string;
  name: string;
  nameAr: string | null;
  kind: "CONTROL" | "INVERTER" | string;
  codes: number;
  models: Array<{ slug: string; name: string; version: string | null; codes: number }>;
}

export interface FaultModelPage {
  slug: string;
  name: string;
  version: string | null;
  brand: { slug: string; name: string; nameAr: string | null; kind: string };
  codes: Array<{ code: string; codeSlug: string; meaningAr: string; meaningEn: string | null }>;
}

export interface FaultCodePage {
  code: string;
  codeSlug: string;
  meaningAr: string;
  meaningEn: string | null;
  causesAr: string[];
  causesEn: string[];
  checkStepsAr: string[];
  checkStepsEn: string[];
  source: { type: FaultSource; note: string; url: string | null };
  reviewedAt: string | null;
  updatedAt: string;
  model: { slug: string; name: string; version: string | null };
  brand: { slug: string; name: string; nameAr: string | null; kind: string };
  relatedItems: Array<{ id: string; slug: string | null; name: string; nameAr: string | null; categoryId: string }>;
  relatedCategories: Array<{ id: string; slug: string; name: string; nameAr: string | null }>;
  siblings: Array<{ code: string; codeSlug: string }>;
}

export interface FaultSearchHit {
  code: string;
  codeSlug: string;
  meaningAr: string;
  meaningEn: string | null;
  model: { slug: string; name: string; version: string | null };
  brand: { slug: string; name: string; nameAr: string | null };
  path: string;
}

const seg = (s: string) => encodeURIComponent(s);

export const fetchFaultBrands = async () => (await apiGet<FaultBrandSummary[]>("/public/fault-codes")) ?? [];
export const fetchFaultBrand = (brand: string) => apiGet<FaultBrandSummary>(`/public/fault-codes/${seg(brand)}`);
export const fetchFaultModel = (brand: string, model: string) => apiGet<FaultModelPage>(`/public/fault-codes/${seg(brand)}/${seg(model)}`);
export const fetchFaultCode = (brand: string, model: string, code: string) =>
  apiGet<FaultCodePage>(`/public/fault-codes/${seg(brand)}/${seg(model)}/${seg(code)}`);
export const fetchFaultSearch = async (q: string) =>
  (await apiGet<{ q: string; results: FaultSearchHit[] }>(`/public/fault-codes/search?q=${encodeURIComponent(q)}`))?.results ?? [];
export const fetchFaultPaths = async () =>
  (await apiGet<Array<{ brand: string; model: string; code: string; updatedAt: string }>>("/public/fault-codes/paths")) ?? [];
