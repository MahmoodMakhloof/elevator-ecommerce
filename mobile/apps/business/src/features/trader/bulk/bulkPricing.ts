/**
 * Pure rules of the bulk pricing screen (trader/products/bulk): adjust many
 * listing prices at once, then send only the changed rows to
 * POST /supplier/listings/bulk (preview with dryRun first, like the web
 * quick-edit grid and the Excel import — same price guard).
 */

export interface BulkRow {
  itemId: string;
  /** Server values. */
  price: number;
  stock: number;
  /** Edited values (strings as typed). */
  editPrice: string;
  editStock: string;
}

/** Applies a percentage to a price, rounded to piastres; never below 0.01. */
export function adjustPrice(price: number, percent: number): number {
  if (!Number.isFinite(price) || !Number.isFinite(percent)) return price;
  const next = Math.round(price * (1 + percent / 100) * 100) / 100;
  return Math.max(0.01, next);
}

function num(v: string): number {
  const n = Number(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : NaN;
}

/** A row is changed when its typed price or stock differs from the server's. */
export function isChanged(r: BulkRow): boolean {
  return num(r.editPrice) !== r.price || Math.round(num(r.editStock)) !== r.stock;
}

export type RowError = 'price' | 'stock' | null;

export function rowError(r: BulkRow): RowError {
  const p = num(r.editPrice);
  if (!(p > 0)) return 'price';
  const s = num(r.editStock);
  if (!Number.isInteger(s) || s < 0) return 'stock';
  return null;
}

/** Rows to send: changed and valid, with both price and stock (a blank stock would mean 0). */
export function changedRows(rows: BulkRow[]): Array<{ itemId: string; supplierPrice: number; stock: number }> {
  return rows
    .filter((r) => isChanged(r) && !rowError(r))
    .map((r) => ({ itemId: r.itemId, supplierPrice: num(r.editPrice), stock: Math.round(num(r.editStock)) }));
}
