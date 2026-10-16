import { toLatinDigits } from "./latin-digits";

/**
 * Quick edit («وضع التعديل السريع»): the supplier's products and any catalog
 * items they add, priced in one grid. Pure helpers, shared by the page and its
 * tests.
 */

export interface QuickListing {
  id: string;
  price: number;
  stock: number;
  status: "ACTIVE" | "INACTIVE" | "PENDING_REVIEW";
}

export interface QuickRow {
  itemId: string;
  name: string;
  /** The other-language name, when it differs. */
  secondary: string;
  /** Description in the active language, and in the other one when it differs (for the details popup). */
  description?: string;
  descriptionOther?: string;
  brand?: string;
  images: unknown;
  categoryId: string;
  categoryName: string;
  /** The supplier's listing on this item; null for a catalog item added to the grid. */
  listing: QuickListing | null;
}

/** Raw text per field, so a half-typed "12." is not lost. */
export interface Draft {
  price?: string;
  stock?: string;
}

/**
 * - unchanged: a listing whose values were not changed
 * - empty: a catalog item with neither price nor stock — not sold, not saved
 * - ready: price and stock, will be saved
 * - noStock: a price but no stock — saved with stock 0 (listed, not orderable)
 * - noPrice: a stock but no price — cannot be listed, not saved
 * - cleared: a listing whose price was erased — not saved (pause or delete it instead)
 * - invalid: a value that is not a number we accept — blocks saving
 */
export type RowState = "unchanged" | "empty" | "ready" | "noStock" | "noPrice" | "cleared" | "invalid";

export interface RowEval {
  state: RowState;
  priceText: string;
  stockText: string;
  price: number | null;
  stock: number | null;
  /** Something to send on save. */
  changed: boolean;
}

const clean = (text: string) => toLatinDigits(text).replace(/,/g, "").trim();

/** A price above 0, or null when blank or not a number. */
export function parsePrice(text: string): number | null {
  const c = clean(text);
  const n = Number(c);
  return c !== "" && Number.isFinite(n) && n > 0 ? n : null;
}

/** A whole number, 0 or more, or null when blank or not one. */
export function parseStock(text: string): number | null {
  const c = clean(text);
  const n = Number(c);
  return c !== "" && Number.isInteger(n) && n >= 0 ? n : null;
}

export function evaluateRow(row: QuickRow, draft: Draft | undefined): RowEval {
  const priceText = draft?.price ?? (row.listing ? String(row.listing.price) : "");
  const stockText = draft?.stock ?? (row.listing ? String(row.listing.stock) : "");
  const priceBlank = clean(priceText) === "";
  const stockBlank = clean(stockText) === "";
  const price = parsePrice(priceText);
  const stock = parseStock(stockText);
  const out = (state: RowState, changed = false): RowEval => ({ state, priceText, stockText, price, stock, changed });

  if ((!priceBlank && price === null) || (!stockBlank && stock === null)) return out("invalid");

  if (row.listing) {
    if (priceBlank) return out("cleared");
    const finalStock = stock ?? 0;
    const changed = price !== row.listing.price || finalStock !== row.listing.stock;
    if (!changed) return out("unchanged");
    return out(stockBlank ? "noStock" : "ready", true);
  }

  if (priceBlank && stockBlank) return out("empty");
  if (priceBlank) return out("noPrice");
  return out(stockBlank ? "noStock" : "ready", true);
}

export interface SaveRow {
  itemId: string;
  supplierPrice: number;
  /** null = blank, which the server stores as 0. */
  stock: number | null;
}

/** The rows a save sends: every changed row with a price, in grid order. */
export function rowsToSave(rows: QuickRow[], drafts: Record<string, Draft>): SaveRow[] {
  const out: SaveRow[] = [];
  for (const row of rows) {
    const e = evaluateRow(row, drafts[row.itemId]);
    if (e.changed && e.price !== null) out.push({ itemId: row.itemId, supplierPrice: e.price, stock: e.stock });
  }
  return out;
}

export interface CategoryGroup {
  id: string;
  name: string;
  rows: QuickRow[];
}

/** Rows grouped by category, categories and rows in name order. */
export function groupByCategory(rows: QuickRow[], locale: string): CategoryGroup[] {
  const groups = new Map<string, CategoryGroup>();
  for (const row of rows) {
    let g = groups.get(row.categoryId);
    if (!g) {
      g = { id: row.categoryId, name: row.categoryName, rows: [] };
      groups.set(row.categoryId, g);
    }
    g.rows.push(row);
  }
  const byName = (a: string, b: string) => a.localeCompare(b, locale);
  const list = [...groups.values()].sort((a, b) => byName(a.name, b.name));
  for (const g of list) g.rows.sort((a, b) => byName(a.name, b.name));
  return list;
}

/**
 * Adds catalog items to the grid: every one, or only those in `categoryIds`.
 * Items already in the grid (listed or added before) are never duplicated.
 */
export function addCatalog(current: QuickRow[], catalog: QuickRow[], categoryIds: string[] | null): QuickRow[] {
  const have = new Set(current.map((r) => r.itemId));
  const wanted = categoryIds ? new Set(categoryIds) : null;
  const added: QuickRow[] = [];
  for (const row of catalog) {
    if (have.has(row.itemId) || (wanted && !wanted.has(row.categoryId))) continue;
    have.add(row.itemId);
    added.push(row);
  }
  return added.length ? [...current, ...added] : current;
}

/** Splits a save into requests the API accepts (its JSON body limit is 100kb). */
export function chunk<T>(list: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

export const QUICK_EDIT_BATCH = 400;
