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

/** Resolve a product by its SEO slug (Arabic-preserving). */
export async function fetchItemBySlug(slug: string): Promise<Item | null> {
  try {
    return await fetchFromApi<Item>(
      `/client/items/slug/${encodeURIComponent(slug)}`,
    );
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

/**
 * The whole public catalogue, for pages that aggregate across it (the prices
 * hub). Cached like a category page; degrades to [] rather than throwing.
 */
export async function fetchAllItems(): Promise<Item[]> {
  try {
    const res = await fetchFromApi<{ items: Item[] }>(`/client/items?limit=2000`, undefined, {
      revalidate: 300,
    });
    return Array.isArray(res.items) ? res.items : [];
  } catch {
    return [];
  }
}

/** Lightweight item list for the sitemap — slug/id + updatedAt only. */
export async function fetchAllItemsForSitemap(): Promise<
  { id: string; slug?: string; updatedAt?: string }[]
> {
  try {
    const res = await fetchFromApi<{
      items: { id: string; slug?: string; updatedAt?: string }[];
    }>(`/client/items?limit=2000`, undefined, { revalidate: 3600 });
    return Array.isArray(res.items) ? res.items : [];
  } catch {
    return [];
  }
}

/**
 * One page of the public catalogue, optionally narrowed to a category.
 * Used by the browse page and every category landing page to put real
 * products in the server-rendered HTML. Degrades to an empty list rather than
 * throwing: a catalogue page that renders without its grid is far better than
 * a 500, and the client browser re-fetches on mount anyway.
 */
export async function fetchCatalogPage(params: {
  categoryId?: string;
  limit?: number;
}): Promise<{ items: Item[]; total: number }> {
  const query = new URLSearchParams({
    page: "1",
    limit: String(params.limit ?? 24),
    ...(params.categoryId ? { categoryId: params.categoryId } : {}),
  });
  try {
    const res = await fetchFromApi<{ items: Item[]; total: number }>(
      `/client/items?${query.toString()}`,
      undefined,
      { revalidate: 300 },
    );
    return { items: res.items ?? [], total: res.total ?? 0 };
  } catch {
    return { items: [], total: 0 };
  }
}

/**
 * Every category — top-level and sub — flattened, each child carrying its
 * parent. `/categories` returns only the 9 top-level categories with their
 * children nested, and resolving slugs against that list alone left all ~43
 * subcategory pages (where the products actually live) answering 404, while
 * product breadcrumbs and the header menu linked straight to them.
 */
export async function fetchAllCategories(): Promise<Category[]> {
  const top = await fetchCategories();
  return top.flatMap((parent) => [
    parent,
    ...(parent.children ?? []).map((child) => ({
      ...child,
      parentId: child.parentId ?? parent.id,
      parent: { ...parent, children: undefined },
    })),
  ]);
}

/** Resolve a category (top-level or sub) by its SEO slug. */
export async function fetchCategoryBySlug(
  slug: string,
): Promise<Category | null> {
  const categories = await fetchAllCategories();
  return categories.find((c) => c.slug === slug) ?? null;
}
