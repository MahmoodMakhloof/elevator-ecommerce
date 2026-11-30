import "server-only";
import { fetchFromApi } from "@/lib/api/server";
import type { Listing, SellerPage } from "./types";

/** USED-MARKET — server reads for SEO pages (anonymous: masked text, never contact data). */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function fetchPublicListing(id: string): Promise<Listing | null> {
  if (!UUID_RE.test(id)) return null;
  try {
    return await fetchFromApi<Listing>(`/used/listings/${id}`, undefined, { revalidate: 120 });
  } catch {
    return null;
  }
}

export async function fetchSellerPage(userId: string): Promise<SellerPage | null> {
  if (!UUID_RE.test(userId)) return null;
  try {
    return await fetchFromApi<SellerPage>(`/used/sellers/${userId}`, undefined, { revalidate: 300 });
  } catch {
    return null;
  }
}

export async function fetchUsedSitemap(): Promise<Array<{ id: string; updatedAt: string }>> {
  try {
    const rows = await fetchFromApi<Array<{ id: string; updatedAt: string }>>("/used/sitemap", undefined, { revalidate: 3600 });
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
}
