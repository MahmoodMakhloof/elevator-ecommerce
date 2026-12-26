import "server-only";
import { fetchFromApi, nullIfNotFound } from "@/lib/api/server";
import type { FaultShape } from "./reader";

/**
 * Server-side reads of the public fault-code library (backend
 * public/fault-codes/*, REVIEWED codes only). The reads that decide whether a
 * page exists say «no» only when the API does (nullIfNotFound); lists degrade
 * to empty.
 */

const REVALIDATE = 300; // reviewed codes change rarely; a review surfaces within 5 minutes

const read = <T,>(path: string, revalidate: number = REVALIDATE) => fetchFromApi<T>(path, { headers: { Accept: "application/json" } }, { revalidate });
const list = <T,>(path: string, revalidate?: number): Promise<T | null> => read<T>(path, revalidate).catch(() => null);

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

export const fetchFaultBrands = async () => (await list<FaultBrandSummary[]>("/public/fault-codes")) ?? [];
export const fetchFaultBrand = (brand: string) => nullIfNotFound(read<FaultBrandSummary>(`/public/fault-codes/${seg(brand)}`));
export const fetchFaultModel = (brand: string, model: string) => nullIfNotFound(read<FaultModelPage>(`/public/fault-codes/${seg(brand)}/${seg(model)}`));
export const fetchFaultCode = (brand: string, model: string, code: string) =>
  nullIfNotFound(read<FaultCodePage>(`/public/fault-codes/${seg(brand)}/${seg(model)}/${seg(code)}`));
export const fetchFaultSearch = async (q: string) =>
  (await list<{ q: string; results: FaultSearchHit[] }>(`/public/fault-codes/search?q=${encodeURIComponent(q)}`))?.results ?? [];
export interface GuideCodesBoard {
  brand: { slug: string; name: string; nameAr: string | null };
  model: { slug: string; name: string; nameAr?: string | null; version: string | null };
  codes: FaultShape[];
}
/**
 * The codes that lead to a maintenance guide, card by card. The guide pages are built while the API may be
 * down (a deploy), so they ask again after a minute instead of five.
 */
export const fetchCodesByGuide = async (slug: string) => (await list<{ boards: GuideCodesBoard[] }>(`/public/fault-codes/by-guide/${seg(slug)}`, 60))?.boards ?? [];
export const fetchFaultPaths = async () =>
  (await list<Array<{ brand: string; model: string; code: string; updatedAt: string }>>("/public/fault-codes/paths")) ?? [];
