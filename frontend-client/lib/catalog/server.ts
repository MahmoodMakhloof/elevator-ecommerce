import "server-only";
import { fetchFromApi } from "@/lib/api/server";
import type { Item, Category } from "@/lib/types";

/**
 * Server-side catalog reads for SEO rendering (metadata, JSON-LD, sitemap).
 * These never throw into a render tree — they degrade to null/[] so a failing
 * API can never blank a page or 500 the sitemap.
 */

export async function fetchItem(id: string): Promise<Item | null> {
  try {
    return await fetchFromApi<Item>(`/client/items/${encodeURIComponent(id)}`);
  } catch {
    return null;
  }
}

export async function fetchCategories(): Promise<Category[]> {
  try {
    const data = await fetchFromApi<Category[]>(`/categories`);
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

/** Lightweight item list for the sitemap — id + updatedAt only. */
export async function fetchAllItemsForSitemap(): Promise<
  { id: string; updatedAt?: string }[]
> {
  try {
    const res = await fetchFromApi<{
      items: { id: string; updatedAt?: string }[];
    }>(`/client/items?limit=2000`, undefined, { revalidate: 3600 });
    return Array.isArray(res.items) ? res.items : [];
  } catch {
    return [];
  }
}
