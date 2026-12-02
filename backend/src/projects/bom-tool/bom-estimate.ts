/**
 * Estimated cost of a BOM (docs/BOM_TOOL.md, «تقديري»). Pure, no I/O.
 *
 * Source per line, in order:
 * 1. CATALOG — the line resolved to a catalog item that the pricing engine
 *    can price: the regular public customer price (no pro discount, no
 *    supplier price), × quantity.
 * 2. NONE — no catalog match or no purchasable listing. Open-market offer
 *    history is NOT used: the open-market module exposes no public or
 *    admin-safe price aggregate (only per-request offers, private to their
 *    customer), so these lines show «غير متاح».
 *
 * The total is shown as a range (± ESTIMATE_SPREAD) because catalog prices
 * move between today and the purchase, and it only covers the priced lines
 * (`unpricedLines` says how many are left out).
 */

export const ESTIMATE_CURRENCY = "EGP";
/** ± share applied to the priced total to form the «تقديري» range. */
export const ESTIMATE_SPREAD = 0.1;
/** Most lines one estimate call may carry (same cap as an export). */
export const MAX_ESTIMATE_LINES = 500;

export type EstimateSource = "CATALOG" | "NONE";

export interface EstimateLineInput {
  /** Client key (guest line key / bom item id); echoed back. */
  key: string;
  /** Raw catalog item id, when the line resolved to one. */
  itemId?: string | null;
  quantity: number;
}

/** What the pricing engine said about one catalog item. */
export interface CatalogPrice {
  /** Regular public unit price; 0/null = not purchasable. */
  unitPrice: number | null;
  /** Units the store can ship now. */
  stock: number;
}

export interface EstimatedLine {
  key: string;
  itemId: string | null;
  source: EstimateSource;
  unitPrice: number | null;
  total: number | null;
  /** True when the store can ship the full quantity now. */
  inStock: boolean;
}

export interface EstimateSummary {
  currency: string;
  /** Σ priced line totals (point estimate). */
  subtotal: number;
  low: number;
  high: number;
  spread: number;
  pricedLines: number;
  unpricedLines: number;
  totalLines: number;
  /** Always UNAVAILABLE today (see file comment). */
  marketHistory: "UNAVAILABLE";
}

export interface BomEstimate {
  lines: EstimatedLine[];
  summary: EstimateSummary;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Distinct item ids worth pricing (lines with a positive quantity and an id). */
export function itemIdsToPrice(lines: EstimateLineInput[]): string[] {
  return [...new Set(lines.filter((l) => l.itemId && Number(l.quantity) > 0).map((l) => String(l.itemId)))];
}

/** The total range: subtotal ± spread, rounded to whole currency units. */
export function estimateRange(subtotal: number, spread = ESTIMATE_SPREAD): { low: number; high: number } {
  const s = Number.isFinite(subtotal) && subtotal > 0 ? subtotal : 0;
  const k = Math.min(0.9, Math.max(0, Number.isFinite(spread) ? spread : ESTIMATE_SPREAD));
  // Rounded to cents first so float noise (100 × 0.9 = 89.99…) never shifts a unit.
  return { low: Math.floor(round2(s * (1 - k))), high: Math.ceil(round2(s * (1 + k))) };
}

export function estimateBom(
  lines: EstimateLineInput[],
  prices: Map<string, CatalogPrice>,
  opts: { currency?: string; spread?: number } = {},
): BomEstimate {
  const out: EstimatedLine[] = lines.map((line) => {
    const qty = Number(line.quantity) > 0 ? Number(line.quantity) : 0;
    const itemId = line.itemId ? String(line.itemId) : null;
    const price = itemId ? prices.get(itemId) : undefined;
    const unit = price && Number(price.unitPrice) > 0 ? round2(Number(price.unitPrice)) : null;
    if (!unit || !qty) {
      return { key: line.key, itemId, source: "NONE", unitPrice: null, total: null, inStock: false };
    }
    return {
      key: line.key,
      itemId,
      source: "CATALOG",
      unitPrice: unit,
      total: round2(unit * qty),
      inStock: (price?.stock ?? 0) >= qty,
    };
  });
  const subtotal = round2(out.reduce((sum, l) => sum + (l.total ?? 0), 0));
  const pricedLines = out.filter((l) => l.source === "CATALOG").length;
  const spread = opts.spread ?? ESTIMATE_SPREAD;
  return {
    lines: out,
    summary: {
      currency: opts.currency ?? ESTIMATE_CURRENCY,
      subtotal,
      ...estimateRange(subtotal, spread),
      spread,
      pricedLines,
      unpricedLines: out.length - pricedLines,
      totalLines: out.length,
      marketHistory: "UNAVAILABLE",
    },
  };
}

/** Validates the body of POST /projects/bom/estimate. Throws a message on bad input. */
export function normalizeEstimateLines(raw: unknown, max = MAX_ESTIMATE_LINES): EstimateLineInput[] {
  if (!Array.isArray(raw)) throw new Error("lines must be an array");
  if (raw.length > max) throw new Error(`at most ${max} lines`);
  return raw.map((entry, i) => {
    const e = (entry && typeof entry === "object" ? entry : {}) as Record<string, unknown>;
    const quantity = Number(e.quantity);
    if (!Number.isFinite(quantity) || quantity < 0 || quantity > 1_000_000) {
      throw new Error(`line ${i + 1}: quantity must be a number`);
    }
    const itemId = typeof e.itemId === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(e.itemId) ? e.itemId : null;
    const key = typeof e.key === "string" && e.key.trim() ? e.key.trim().slice(0, 64) : `l${i + 1}`;
    return { key, itemId, quantity };
  });
}
