import type { CompletedProject } from "@/lib/trust/types";
import type { Brand } from "@/lib/types";
import { bundledBrandLogo } from "@/lib/brands/logos";

/**
 * Pure selection helpers for the home page's data-driven sections. Each one
 * turns a raw API result into exactly what a section renders, so the rule
 * "no data → the section renders nothing, never a fake value" is tested here
 * rather than inside React.
 */

/** Egypt's governorates; the delivery promise on the numbers row. */
const EGYPT_GOVERNORATES = 27;

export interface HomeStats {
  products?: number;
  categories?: number;
  brands?: number;
  governorates: number;
}

/** Counts for the numbers row. A count that failed to load is left undefined. */
export function buildHomeStats(input: {
  itemsTotal: unknown;
  categories: unknown[];
  brands: unknown[];
}): HomeStats {
  const count = (list: unknown[]) => (list.length > 0 ? list.length : undefined);
  const products =
    typeof input.itemsTotal === "number" && Number.isFinite(input.itemsTotal) && input.itemsTotal > 0
      ? input.itemsTotal
      : undefined;
  return {
    products,
    categories: count(input.categories),
    brands: count(input.brands),
    governorates: EGYPT_GOVERNORATES,
  };
}

/**
 * The API base the *browser* can reach. Inside Docker the server-side
 * `API_URL` is the internal `http://backend:4422/...`, which must never end
 * up in HTML, so the public URL wins whenever it is set.
 */
export function publicApiBase(env: { NEXT_PUBLIC_API_URL?: string; API_URL?: string }): string | undefined {
  return env.NEXT_PUBLIC_API_URL?.trim() || env.API_URL?.trim() || undefined;
}

/**
 * Brand logos come back from `/brands/public` as paths relative to the API
 * host (`/uploads/...`), unlike product and category images, which are
 * absolute. `apiBase` is the API URL (".../api/v1"); its origin is prefixed.
 * Absolute URLs and empty values pass through unchanged.
 */
export function absoluteUploadUrl(src: string | null | undefined, apiBase: string | undefined): string | null {
  const value = (src ?? "").trim();
  if (!value) return null;
  if (/^https?:\/\//i.test(value)) return value;
  if (!apiBase) return null;
  try {
    return new URL(value, new URL(apiBase).origin).toString();
  } catch {
    return null;
  }
}

/**
 * The brands with the most products, logo or not; brands with no products
 * are dropped and logo paths are made absolute (see `absoluteUploadUrl`).
 */
export function topBrands(brands: Brand[], limit = 12, apiBase?: string): Brand[] {
  return brands
    .filter((b) => (b.productCount ?? 0) > 0)
    .sort((a, b) => (b.productCount ?? 0) - (a.productCount ?? 0))
    .slice(0, limit)
    .map((b) => ({ ...b, logo: absoluteUploadUrl(b.logo, apiBase) ?? bundledBrandLogo(b.slug) }));
}

/**
 * Projects for "Our work": only those with a cover photo, and only when there
 * are at least `min` of them — three cards look like a track record, one
 * looks like an excuse.
 */
export function showcaseProjects(projects: CompletedProject[], min = 3, max = 6): CompletedProject[] {
  const withCover = projects.filter((p) => Array.isArray(p.images) && typeof p.images[0] === "string" && p.images[0]);
  return withCover.length >= min ? withCover.slice(0, max) : [];
}
