/**
 * Quote cart (v11, docs/OPEN_MARKET.md «Quote cart»): several products asked in
 * one go (POST /market/requests/batch) and catalog-linked requests
 * (`storeItemId`). Pure rules, no database: specs in market-batch.spec.ts.
 *
 * - Each batch item is a normal PartRequest; they share `batchId`.
 * - A catalog-linked item takes its title, description, category and catalog
 *   photos from the store item (Item); the customer's values for those are
 *   ignored. The customer's own photos come after the catalog ones, and their
 *   note goes to `customerNote` (the description stays the catalog text).
 * - The daily request cap counts a batch as ONE request.
 */

/** Items in one batch (the cart's «اطلب عروض أسعار» group). */
export const MAX_BATCH_ITEMS = 20;
/** Quantity per batch item. */
export const MAX_BATCH_QUANTITY = 999;
/** The customer's note on a line. */
export const MAX_CUSTOMER_NOTE = 1000;
/** Catalog photos copied onto a request (the customer's own photos come on top). */
export const MAX_CATALOG_IMAGES = 3;
/** A store item id as sent by the clients (uuid in practice; kept loose, never trusted). */
export const STORE_ITEM_ID = /^[A-Za-z0-9-]{1,64}$/;

export type BatchCondition = 'NEW' | 'ANY';

/** The store item fields a request snapshot needs. */
export interface CatalogItemRow {
  id: string;
  name: string;
  nameAr: string | null;
  description: string | null;
  descriptionAr: string | null;
  categoryId: string | null;
  images: unknown;
}

/** The catalog photos of a store item: strings only, trimmed, no duplicates, at most MAX_CATALOG_IMAGES. */
export function catalogImages(images: unknown, max = MAX_CATALOG_IMAGES): string[] {
  if (!Array.isArray(images)) return [];
  const out: string[] = [];
  for (const v of images) {
    const u = typeof v === 'string' ? v.trim() : '';
    if (u && u.length <= 500 && !out.includes(u)) out.push(u);
    if (out.length >= max) break;
  }
  return out;
}

/** What a catalog-linked request stores from the catalog, in the customer's language (Arabic first). */
export function catalogSnapshot(item: CatalogItemRow, locale: string) {
  const ar = locale === 'ar';
  const name = ((ar ? item.nameAr || item.name : item.name || item.nameAr) ?? '').trim();
  const description = ((ar ? item.descriptionAr || item.description : item.description || item.descriptionAr) ?? '').trim();
  return {
    title: name.slice(0, 200),
    description: description ? description.slice(0, 4000) : null,
    categoryId: item.categoryId ?? null,
    images: catalogImages(item.images),
  };
}

/** The customer's own photos: the catalog ones they may have sent back are dropped (they are added by the server). */
export function ownExtraImages(client: string[] | undefined | null, catalog: string[]): string[] {
  const seen = new Set(catalog);
  const out: string[] = [];
  for (const u of client ?? []) {
    if (typeof u !== 'string' || seen.has(u)) continue;
    seen.add(u);
    out.push(u);
  }
  return out;
}

/** Catalog photos first, then the customer's (no duplicates). */
export function mergeImages(catalog: string[], own: string[]): string[] {
  return [...catalog, ...ownExtraImages(own, catalog)];
}

/** NEW → new only; ANY → new or used (the existing «أقبل قطع مستعملة» flag). */
export function acceptUsedOf(condition: BatchCondition | undefined | null): boolean {
  return condition === 'ANY';
}

export function conditionOf(acceptUsed: boolean | null | undefined): BatchCondition {
  return acceptUsed ? 'ANY' : 'NEW';
}

/**
 * Requests counted against the daily cap: every single request, and every
 * batch once whatever its size.
 */
export function capUsage(rows: Array<{ batchId: string | null }>): number {
  const batches = new Set<string>();
  let singles = 0;
  for (const r of rows) {
    if (r.batchId) batches.add(r.batchId);
    else singles++;
  }
  return singles + batches.size;
}

/**
 * Groups a trader's new dispatch rows so items of the same batch are announced
 * together: rows without a batch (or alone from theirs) stay one per group;
 * rows of the same batch form one group, in the order first seen.
 */
export function groupByBatch<T>(rows: T[], batchIdOf: (row: T) => string | null | undefined): T[][] {
  const groups: T[][] = [];
  const byBatch = new Map<string, T[]>();
  for (const r of rows) {
    const b = batchIdOf(r);
    if (!b) {
      groups.push([r]);
      continue;
    }
    const g = byBatch.get(b);
    if (g) g.push(r);
    else {
      const list = [r];
      byBatch.set(b, list);
      groups.push(list);
    }
  }
  return groups;
}

/** Batch sizes from a groupBy over batchId (Prisma `_count` as a number or `{ _all }`). */
export function batchSizes(rows: Array<{ batchId: string | null; _count: number | { _all?: number } | null }>): Map<string, number> {
  const out = new Map<string, number>();
  for (const r of rows) {
    if (!r.batchId) continue;
    const n = typeof r._count === 'number' ? r._count : r._count?._all ?? 0;
    out.set(r.batchId, n);
  }
  return out;
}
