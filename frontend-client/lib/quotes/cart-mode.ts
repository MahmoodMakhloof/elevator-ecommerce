/**
 * Quote cart (v11, owner decisions 2026-12-07).
 *
 * The cart is client-side (localStorage, `cart-storage`). Each line has a
 * mode:
 *   BUY   → section A «اشترِ من مونترا», the normal checkout.
 *   QUOTE → section B «اطلب عروض أسعار», sent as ONE batch quote request
 *           (POST /market/requests/batch).
 *
 * A line with no positive price (a quote-only product) is always QUOTE. A
 * priced line is BUY unless the customer moved it to B. Carts saved before
 * v11 have no `mode`: they read as BUY (or QUOTE when unpriced), so nothing
 * changes for them. Pure helpers only, so they are unit-tested on their own.
 */

export type CartLineMode = "BUY" | "QUOTE";
export type QuoteCondition = "NEW" | "ANY";

/** What the customer may edit on a catalog-linked line (decision 4). */
export interface QuoteLineDetails {
  /** NEW = new only; ANY = new or used. */
  condition?: QuoteCondition;
  /** Size, model, spec… sent as `customerNote`. */
  note?: string;
  /** The customer's own extra photos (private upload urls). */
  images?: string[];
}

export interface ModeLine {
  price: number;
  mode?: CartLineMode | string | null;
}

export const MAX_BATCH_ITEMS = 20;
export const MAX_BATCH_QTY = 999;
export const MAX_LINE_PHOTOS = 4;
export const MAX_NOTE = 1000;

/** True for a line with no positive price: it can only be quoted. */
export const isQuoteOnly = (line: { price: number }): boolean => !(Number(line.price) > 0);

/** The line's effective mode; old saved lines (no mode) are BUY. */
export function lineMode(line: ModeLine): CartLineMode {
  if (isQuoteOnly(line)) return "QUOTE";
  return line.mode === "QUOTE" ? "QUOTE" : "BUY";
}

export const isBuyLine = (line: ModeLine): boolean => lineMode(line) === "BUY";
export const isQuoteLine = (line: ModeLine): boolean => lineMode(line) === "QUOTE";

/** Section A: the lines checkout takes. */
export const buyLines = <T extends ModeLine>(lines: T[]): T[] => lines.filter(isBuyLine);
/** Section B: the lines the batch quote request takes. */
export const quoteLines = <T extends ModeLine>(lines: T[]): T[] => lines.filter(isQuoteLine);

/** The mode a line may take: a quote-only line never moves to BUY. */
export function nextMode(line: ModeLine, wanted: CartLineMode): CartLineMode {
  return wanted === "BUY" && isQuoteOnly(line) ? "QUOTE" : wanted;
}

/** Any stored value → a mode, or undefined (old carts, CartShare JSON). */
export function parseMode(v: unknown): CartLineMode | undefined {
  return v === "QUOTE" || v === "BUY" ? v : undefined;
}

const clampQty = (n: unknown): number => {
  const q = Math.floor(Number(n));
  return Number.isFinite(q) && q >= 1 ? Math.min(q, MAX_BATCH_QTY) : 1;
};

/** Clean what the customer typed for a line (trim, caps). */
export function cleanDetails(d: QuoteLineDetails | undefined): QuoteLineDetails {
  const note = (d?.note ?? "").slice(0, MAX_NOTE);
  const images = Array.isArray(d?.images)
    ? d!.images.filter((u): u is string => typeof u === "string" && u.length > 0).slice(0, MAX_LINE_PHOTOS)
    : [];
  return {
    condition: d?.condition === "ANY" ? "ANY" : "NEW",
    note,
    images,
  };
}

/** One item of POST /market/requests/batch (backend contract, v11). */
export interface BatchItemInput {
  storeItemId?: string;
  title?: string;
  description?: string;
  customerNote?: string;
  images?: string[];
  quantity: number;
  condition?: QuoteCondition;
  categoryId?: string;
}

/** A free item added on the batch screen («+ أضف قطعة أخرى»). */
export interface FreeQuoteItem {
  key: string;
  title: string;
  note: string;
  images: string[];
  quantity: number;
  condition: QuoteCondition;
}

/** A catalog-linked cart line → a batch item. The server takes the identity from the catalog. */
export function catalogBatchItem(line: {
  item: { id: string; name: string; nameAr?: string | null; category?: { id: string } | null };
  quantity: number;
  quote?: QuoteLineDetails;
}): BatchItemInput {
  const d = cleanDetails(line.quote);
  const note = d.note?.trim();
  return {
    storeItemId: line.item.id,
    // Ignored by the server when storeItemId is set; a readable fallback only.
    title: (line.item.nameAr || line.item.name || "").trim().slice(0, 200) || undefined,
    quantity: clampQty(line.quantity),
    condition: d.condition,
    ...(note ? { customerNote: note } : {}),
    ...(d.images?.length ? { images: d.images } : {}),
  };
}

/** A free item needs a title (≥ 2 chars) or a photo, exactly like a single request. */
export function freeItemValid(f: Pick<FreeQuoteItem, "title" | "images">): boolean {
  return f.title.trim().length >= 2 || f.images.length > 0;
}

export function freeBatchItem(f: FreeQuoteItem): BatchItemInput {
  const title = f.title.trim();
  const note = f.note.trim();
  return {
    ...(title.length >= 2 ? { title: title.slice(0, 200) } : {}),
    ...(note ? { customerNote: note.slice(0, MAX_NOTE) } : {}),
    ...(f.images.length ? { images: f.images.slice(0, MAX_LINE_PHOTOS) } : {}),
    quantity: clampQty(f.quantity),
    condition: f.condition === "ANY" ? "ANY" : "NEW",
  };
}

/** The whole batch: catalog lines first, then valid free items; null when empty or over the cap. */
export function buildBatchItems(
  lines: Parameters<typeof catalogBatchItem>[0][],
  free: FreeQuoteItem[],
): BatchItemInput[] | null {
  const items = [...lines.map(catalogBatchItem), ...free.filter(freeItemValid).map(freeBatchItem)];
  if (items.length === 0 || items.length > MAX_BATCH_ITEMS) return null;
  return items;
}

/** Group «طلباتي» rows: requests sharing a batchId become one row (first-seen order). */
export function groupByBatch<T extends { id: string; batchId?: string | null; batchSize?: number | null }>(
  rows: T[],
): Array<{ kind: "single"; row: T } | { kind: "batch"; batchId: string; rows: T[] }> {
  const out: Array<{ kind: "single"; row: T } | { kind: "batch"; batchId: string; rows: T[] }> = [];
  const at = new Map<string, number>();
  for (const r of rows) {
    const b = r.batchId;
    if (!b) {
      out.push({ kind: "single", row: r });
      continue;
    }
    const i = at.get(b);
    if (i === undefined) {
      at.set(b, out.length);
      out.push({ kind: "batch", batchId: b, rows: [r] });
    } else {
      (out[i] as { rows: T[] }).rows.push(r);
    }
  }
  // A batch of one on this page with batchSize 1 is just a request.
  return out.map((g) => (g.kind === "batch" && g.rows.length === 1 && (g.rows[0].batchSize ?? 1) <= 1 ? { kind: "single" as const, row: g.rows[0] } : g));
}
