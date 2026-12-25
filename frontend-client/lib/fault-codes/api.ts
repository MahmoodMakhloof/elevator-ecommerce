import "server-only";
import type { FaultShape } from "./reader";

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

async function apiGet<T>(path: string, revalidate: number = REVALIDATE): Promise<T | null> {
  try {
    const res = await fetch(`${API_URL}${path}`, { next: { revalidate }, headers: { Accept: "application/json" } });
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
  models: Array<{ slug: string; name: string; nameAr?: string | null; version: string | null; codes: number; /** Codes shown as lit bars. */ shapes?: number }>;
}

export interface FaultModelPage {
  slug: string;
  name: string;
  nameAr?: string | null;
  version: string | null;
  brand: { slug: string; name: string; nameAr: string | null; kind: string };
  codes: FaultShape[];
}

export interface FaultCodePage extends FaultShape {
  causesAr: string[];
  causesEn: string[];
  checkStepsAr: string[];
  checkStepsEn: string[];
  source: { type: FaultSource; note: string; url: string | null };
  reviewedAt: string | null;
  updatedAt: string;
  model: { slug: string; name: string; nameAr?: string | null; version: string | null };
  brand: { slug: string; name: string; nameAr: string | null; kind: string };
  /** Reviewed maintenance guides on the part the code names. */
  guides?: Array<{ slug: string; titleAr: string; summaryAr: string; checksAr?: string[] }>;
  relatedItems: Array<{ id: string; slug: string | null; name: string; nameAr: string | null; categoryId: string }>;
  relatedCategories: Array<{ id: string; slug: string; name: string; nameAr: string | null }>;
  siblings: FaultShape[];
}

export interface FaultSearchHit extends FaultShape {
  model: { slug: string; name: string; nameAr?: string | null; version: string | null };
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
export interface GuideCodesBoard {
  brand: { slug: string; name: string; nameAr: string | null };
  model: { slug: string; name: string; nameAr?: string | null; version: string | null };
  codes: FaultShape[];
}
/**
 * The codes that lead to a maintenance guide, card by card. The guide pages are built while the API may be
 * down (a deploy), so they ask again after a minute instead of five.
 */
export const fetchCodesByGuide = async (slug: string) => (await apiGet<{ boards: GuideCodesBoard[] }>(`/public/fault-codes/by-guide/${seg(slug)}`, 60))?.boards ?? [];
export const fetchFaultPaths = async () =>
  (await apiGet<Array<{ brand: string; model: string; code: string; updatedAt: string }>>("/public/fault-codes/paths")) ?? [];
