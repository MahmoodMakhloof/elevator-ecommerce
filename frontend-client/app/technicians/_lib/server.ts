import "server-only";
import { fetchFromApi } from "@/lib/api/server";
import type { Paged, ProviderCard, ProviderProfile } from "./api";

/** PROVIDERS — server reads for SEO (anonymous: public profile fields only, never a phone). */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface PublicProviderSeo {
  id: string;
  kind: "TECHNICIAN" | "COMPANY";
  displayName: string;
  logo: string | null;
  bio: string | null;
  rating: number;
  ratingCount: number;
  country: { code: string; nameAr: string; nameEn: string };
  categories: Array<{ nameAr: string; nameEn: string }>;
  regions: Array<{ nameAr: string; nameEn: string }>;
}

export async function fetchPublicProvider(id: string): Promise<PublicProviderSeo | null> {
  if (!UUID_RE.test(id)) return null;
  try {
    return await fetchFromApi<PublicProviderSeo>(`/providers/${id}`, undefined, { revalidate: 300 });
  } catch {
    return null;
  }
}

/**
 * The directory's first page and a profile, read on the server (SEO, owner 2026-12-21):
 * the HTML carries the providers' names and details instead of an empty shell, and
 * the client takes over from there. Anonymous reads: public fields only.
 */
export async function fetchDirectoryFirstPage(countryCode = "EG"): Promise<Paged<ProviderCard> | null> {
  try {
    return await fetchFromApi<Paged<ProviderCard>>(`/providers?countryCode=${countryCode}&page=1&limit=20`, undefined, { revalidate: 300 });
  } catch {
    return null;
  }
}

export async function fetchProviderProfile(id: string): Promise<ProviderProfile | null> {
  if (!UUID_RE.test(id)) return null;
  try {
    return await fetchFromApi<ProviderProfile>(`/providers/${id}`, undefined, { revalidate: 300 });
  } catch {
    return null;
  }
}

export async function fetchProvidersSitemap(): Promise<Array<{ id: string; updatedAt: string }>> {
  try {
    const rows = await fetchFromApi<Array<{ id: string; updatedAt: string }>>("/providers/sitemap", undefined, { revalidate: 3600 });
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
}
