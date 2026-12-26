import "server-only";
import { fetchFromApi, nullIfNotFound } from "@/lib/api/server";
import type { Shelf, ShelfIndex } from "@/lib/catalog/choices";
import type { Brand, Item, Category } from "@/lib/types";

/**
 * Server-side catalog reads for SEO rendering (metadata, JSON-LD, sitemap).
 * List reads degrade to [] so a failing API can never blank a section or 500
 * the sitemap. The by-slug reads that decide whether a page exists are the
 * exception — see nullIfNotFound (lib/api/server.ts).
 */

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
 * Lightweight item list for the sitemap — slug/id, updatedAt and the first
 * picture, from the dedicated no-pricing endpoint. (The paged listing caps at
 * 50, which silently dropped ~1,050 products from the sitemap.)
 */
export async function fetchAllItemsForSitemap(): Promise<
  { id: string; slug?: string; updatedAt?: string; image?: string | null }[]
> {
  try {
    const res = await fetchFromApi<{
      items: { id: string; slug?: string; updatedAt?: string; image?: string | null }[];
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
  /** One choice of that category («italian», «10-hp»). */
  choice?: string;
  limit?: number;
}): Promise<{ items: Item[]; total: number }> {
  const query = new URLSearchParams({
    page: "1",
    limit: String(params.limit ?? 24),
    ...(params.categoryId ? { categoryId: params.categoryId } : {}),
    ...(params.choice ? { facet: params.choice } : {}),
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
 * One shelf with its choices (maker, origin, size) and the name of every product on it. Strict, as the page of a choice
 * exists or not by it; a page that only adds to itself from it catches.
 */
export async function fetchShelf(slug: string): Promise<Shelf | null> {
  return nullIfNotFound(fetchFromApi<Shelf>(`/client/items/shelves/${encodeURIComponent(slug)}`, undefined, { revalidate: 300 }));
}

/** Every shelf's choices with when each last changed: the sitemap, and links from one shelf to another. */
export async function fetchShelves(): Promise<ShelfIndex[]> {
  try {
    const res = await fetchFromApi<{ shelves: ShelfIndex[] }>(`/client/items/shelves`, undefined, { revalidate: 600 });
    return Array.isArray(res.shelves) ? res.shelves : [];
  } catch {
    return [];
  }
}

/** The products nearest to one: its maker's other sizes, and other makers' same size. */
export async function fetchSimilar(itemId: string, limit = 8): Promise<Item[]> {
  try {
    const res = await fetchFromApi<{ items: Item[] }>(`/client/items/similar/${encodeURIComponent(itemId)}?limit=${limit}`, undefined, { revalidate: 300 });
    return Array.isArray(res.items) ? res.items : [];
  } catch {
    return [];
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
