import "server-only";
import { ApiError, fetchFromApi } from "@/lib/api/server";
import type { Brand, Item, Category } from "@/lib/types";

/**
 * Server-side catalog reads for SEO rendering (metadata, JSON-LD, sitemap).
 * List reads degrade to [] so a failing API can never blank a section or 500
 * the sitemap. The by-slug reads that decide whether a page exists are the
 * exception — see nullIfNotFound.
 */

/**
 * For the reads that decide whether a page exists (product, brand, category
 * by slug): null ONLY when the API says 404. Any other failure is thrown.
 *
 * They used to return null on every error, so a timeout or a 429 during a
 * build or an ISR refresh rendered notFound() — and that 404 was cached for
 * the revalidate window and served to Google. A build once baked all 77 brand
 * pages as 404 that way. Thrown, an ISR refresh keeps serving the last good
 * page, and a first render fails as a transient 500 instead of a cached 404.
 */
async function nullIfNotFound<T>(read: Promise<T>): Promise<T | null> {
  try {
    return await read;
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null;
    throw err;
  }
}

export async function fetchItem(id: string): Promise<Item | null> {
  return nullIfNotFound(fetchFromApi<Item>(`/client/items/${encodeURIComponent(id)}`));
}

/** Resolve a product by its SEO slug (Arabic-preserving). */
export async function fetchItemBySlug(slug: string): Promise<Item | null> {
  return nullIfNotFound(fetchFromApi<Item>(`/client/items/slug/${encodeURIComponent(slug)}`));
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
  // The API caps a page at 50 (each item runs a pricing query), so walk the
  // pages. Hourly revalidation keeps that fan-out to one sweep an hour.
  const PAGE = 50;
  const items: Item[] = [];
  try {
    for (let page = 1; page <= 100; page++) {
      const res = await fetchFromApi<{ items: Item[]; total?: number }>(
        `/client/items?page=${page}&limit=${PAGE}`,
        undefined,
        { revalidate: 3600 },
      );
      const batch = Array.isArray(res.items) ? res.items : [];
      items.push(...batch);
      if (batch.length < PAGE || (res.total !== undefined && items.length >= res.total)) break;
    }
    return items;
  } catch {
    return items;
  }
}

/**
 * Lightweight item list for the sitemap — slug/id + updatedAt only, from the
 * dedicated no-pricing endpoint. (The paged listing caps at 50, which silently
 * dropped ~1,050 products from the sitemap.)
 */
export async function fetchAllItemsForSitemap(): Promise<
  { id: string; slug?: string; updatedAt?: string }[]
> {
  try {
    const res = await fetchFromApi<{
      items: { id: string; slug?: string; updatedAt?: string }[];
    }>(`/client/items/sitemap`, undefined, { revalidate: 3600 });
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
  // Strict read (throws on API trouble): an empty list here would 404 every
  // category page, the same failure nullIfNotFound guards against.
  const top = await fetchFromApi<Category[]>(`/categories`);
  const all = (Array.isArray(top) ? top : []).flatMap((parent) => [
    parent,
    ...(parent.children ?? []).map((child) => ({
      ...child,
      parentId: child.parentId ?? parent.id,
      parent: { ...parent, children: undefined },
    })),
  ]);
  return all.find((c) => c.slug === slug) ?? null;
}

/**
 * How many governorates accept parts orders — the same `ordersEnabled` list
 * the checkout dropdown offers, so the product page's delivery line can never
 * promise a governorate checkout would refuse. Null when unknown (the page
 * then omits the line rather than guessing).
 */
export async function fetchOrderGovernorateCount(): Promise<number | null> {
  try {
    const sections = await fetchFromApi<unknown[]>(`/geo/delivery-zones?country=EG&ordersEnabled=true`, undefined, {
      revalidate: 3600,
    });
    return Array.isArray(sections) && sections.length > 0 ? sections.length : null;
  } catch {
    return null;
  }
}

/** Storefront brands: active, with at least one visible product. */
export async function fetchBrands(): Promise<Brand[]> {
  try {
    const data = await fetchFromApi<Brand[]>(`/brands/public`, undefined, { revalidate: 3600 });
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

export async function fetchBrandBySlug(slug: string): Promise<Brand | null> {
  return nullIfNotFound(
    fetchFromApi<Brand>(`/brands/slug/${encodeURIComponent(slug)}`, undefined, {
      revalidate: 300,
    }),
  );
}

/**
 * Every visible product of one brand, in name order. Walks the 50-per-page
 * listing; the largest brand is a few pages.
 */
export async function fetchBrandItems(slug: string): Promise<Item[]> {
  const PAGE = 50;
  const items: Item[] = [];
  try {
    for (let page = 1; page <= 20; page++) {
      const res = await fetchFromApi<{ items: Item[]; total?: number }>(
        `/client/items?brand=${encodeURIComponent(slug)}&page=${page}&limit=${PAGE}`,
        undefined,
        { revalidate: 300 },
      );
      const batch = Array.isArray(res.items) ? res.items : [];
      items.push(...batch);
      if (batch.length < PAGE || (res.total !== undefined && items.length >= res.total)) break;
    }
  } catch {
    // Keep whatever pages arrived; an empty grid still renders the page.
  }
  return items;
}
