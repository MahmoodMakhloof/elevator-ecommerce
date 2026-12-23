/**
 * Pure rules of the bulk pricing screen (trader/products/bulk): adjust many
 * listing prices at once, add catalog items to price, then send only the changed rows to
 * POST /supplier/listings/bulk (preview with dryRun first, like the web
 * quick-edit grid and the Excel import — same price guard).
 */

export interface BulkRow {
  itemId: string;
  /** Server values (0 for an item added from the catalog). */
  price: number;
  stock: number;
  /** Edited values (strings as typed). */
  editPrice: string;
  editStock: string;
  /** Added from the catalog and not one of my products yet. Left blank, it is not sent. */
  fromCatalog?: boolean;
}

/** Applies a percentage to a price, rounded to piastres; never below 0.01. */
export function adjustPrice(price: number, percent: number): number {
  if (!Number.isFinite(price) || !Number.isFinite(percent)) return price;
  const next = Math.round(price * (1 + percent / 100) * 100) / 100;
  return Math.max(0.01, next);
}

const blank = (v: string) => !String(v).trim();

function num(v: string): number {
  if (blank(v)) return NaN;
  const n = Number(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : NaN;
}

/** The given products by a percentage, from the typed price when there is one. Catalog items keep what was typed. */
export function adjustRows(rows: BulkRow[], ids: ReadonlySet<string>, percent: number): BulkRow[] {
  return rows.map((r) => {
    if (r.fromCatalog || !ids.has(r.itemId)) return r;
    const typed = num(r.editPrice);
    return { ...r, editPrice: String(adjustPrice(typed > 0 ? typed : r.price, percent)) };
  });
}

/**
 * A row is changed when its typed price or stock differs from the server's. A catalog item is
 * changed once something is typed in it.
 */
export function isChanged(r: BulkRow): boolean {
  if (r.fromCatalog) return !blank(r.editPrice) || !blank(r.editStock);
  return num(r.editPrice) !== r.price || Math.round(num(r.editStock)) !== r.stock;
}

/** `noPrice` / `noStock`: still to be typed. `price` / `stock`: typed wrong. */
export type RowError = 'price' | 'stock' | 'noPrice' | 'noStock' | null;

export function rowError(r: BulkRow): RowError {
  if (blank(r.editPrice)) return 'noPrice';
  if (!(num(r.editPrice) > 0)) return 'price';
  // Blank is not zero: the trader says how many there are, «0» included.
  if (blank(r.editStock)) return 'noStock';
  const s = num(r.editStock);
  if (!Number.isInteger(s) || s < 0) return 'stock';
  return null;
}

/** Rows to send: changed and valid, with both price and stock. */
export function changedRows(rows: BulkRow[]): Array<{ itemId: string; supplierPrice: number; stock: number }> {
  return rows
    .filter((r) => isChanged(r) && !rowError(r))
    .map((r) => ({ itemId: r.itemId, supplierPrice: num(r.editPrice), stock: Math.round(num(r.editStock)) }));
}

// ------------------------------------------------------------- items from the Montra catalog

export interface CatalogEntry {
  id: string;
  name: string;
  categoryId: string;
  categoryName: string;
}

export interface CatalogGroup {
  id: string;
  name: string;
  items: CatalogEntry[];
}

/** The catalog by category, both in name order, without the items already on the screen. */
export function groupCatalog(items: CatalogEntry[], have: ReadonlySet<string>, locale: string): CatalogGroup[] {
  const groups = new Map<string, CatalogGroup>();
  for (const item of items) {
    if (have.has(item.id)) continue;
    const g = groups.get(item.categoryId) ?? { id: item.categoryId, name: item.categoryName, items: [] };
    g.items.push(item);
    groups.set(item.categoryId, g);
  }
  const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, locale);
  return [...groups.values()].sort(byName).map((g) => ({ ...g, items: g.items.sort(byName) }));
}

/** Blank rows for the chosen categories. */
export function catalogRows(groups: CatalogGroup[], chosen: ReadonlySet<string>): BulkRow[] {
  return groups
    .filter((g) => chosen.has(g.id))
    .flatMap((g) => g.items.map((i) => ({ itemId: i.id, price: 0, stock: 0, editPrice: '', editStock: '', fromCatalog: true })));
}

/**
 * After a (re)load: my products as the server has them, and the catalog items that are still not
 * among them. A price or stock typed and not saved yet stays typed (a quiet refresh never eats it);
 * what was not touched follows the server.
 */
export function mergeServerRows(current: BulkRow[] | null, mine: BulkRow[]): BulkRow[] {
  const have = new Set(mine.map((r) => r.itemId));
  const before = new Map((current ?? []).map((r) => [r.itemId, r]));
  const keep = (typed: string, was: number | null, now: string) => (blank(typed) || num(typed) === was ? now : typed);
  return [
    ...(current ?? []).filter((r) => r.fromCatalog && !have.has(r.itemId)),
    ...mine.map((r) => {
      const b = before.get(r.itemId);
      if (!b) return r;
      return { ...r, editPrice: keep(b.editPrice, b.fromCatalog ? null : b.price, r.editPrice), editStock: keep(b.editStock, b.fromCatalog ? null : b.stock, r.editStock) };
    }),
  ];
}

/** The rows after a save: each saved one is a product with its new values, a refused one keeps what was typed. */
export function markSaved(rows: BulkRow[], sent: ReturnType<typeof changedRows>, failed: ReadonlySet<string>): BulkRow[] {
  const saved = new Map(sent.filter((s) => !failed.has(s.itemId)).map((s) => [s.itemId, s]));
  return rows.map((r) => {
    const s = saved.get(r.itemId);
    return s ? { itemId: r.itemId, price: s.supplierPrice, stock: s.stock, editPrice: String(s.supplierPrice), editStock: String(s.stock) } : r;
  });
}

/** One line of the drawn list: a title over a group, or a row and its place in the group's card. */
export type BulkLine = { key: string; title: string; count: number } | { key: string; row: BulkRow; first: boolean; last: boolean };

/**
 * Catalog items under their category, then my products. The titles show only while there are
 * catalog items: without them the list is the products alone, as always.
 */
export function bulkLines(rows: BulkRow[], categoryOf: (itemId: string) => string, mineTitle: string): BulkLine[] {
  const lines: BulkLine[] = [];
  const card = (list: BulkRow[]) => list.forEach((row, i) => lines.push({ key: row.itemId, row, first: i === 0, last: i === list.length - 1 }));
  const mine = rows.filter((r) => !r.fromCatalog);
  const added = new Map<string, BulkRow[]>();
  for (const r of rows) {
    if (!r.fromCatalog) continue;
    const title = categoryOf(r.itemId);
    const list = added.get(title);
    if (list) list.push(r);
    else added.set(title, [r]);
  }
  for (const [title, list] of added) {
    lines.push({ key: `title:${title}`, title, count: list.length });
    card(list);
  }
  if (added.size && mine.length) lines.push({ key: 'title:mine', title: mineTitle, count: mine.length });
  card(mine);
  return lines;
}
