/**
 * Money maths behind the /join interactive demo. Pure and deterministic so the
 * demo UI only renders what these return. Mirrors how the real supplier price
 * sheet review and the cabin-factory price list behave, with sample numbers.
 */

import { parseTypedNumber } from "./digits";

// ---------------------------------------------------------------------------
// Supplier price sheet
// ---------------------------------------------------------------------------

/** A new price more than 40% away from the current one is flagged for review. */
export const PRICE_JUMP_THRESHOLD = 0.4;

/** True when `next` is more than `threshold` (ratio) away from `current`. */
export function isBigPriceJump(
  current: number,
  next: number,
  threshold = PRICE_JUMP_THRESHOLD
): boolean {
  if (!(current > 0)) return false;
  return Math.abs(next - current) / current > threshold;
}

export interface SheetRow {
  id: string;
  price: number;
  stock: number;
}

/** What the person typed into a row's cells (raw text, any digits). */
export interface SheetDraft {
  price: string;
  stock: string;
}

export interface SheetReviewRow {
  id: string;
  oldPrice: number;
  newPrice: number;
  oldStock: number;
  newStock: number;
  priceChanged: boolean;
  stockChanged: boolean;
  /** Either the price or the stock changed. */
  changed: boolean;
  /** New price is far from the current one — show «فرق كبير عن السوق». */
  bigJump: boolean;
}

export type SheetReview =
  | { ok: true; rows: SheetReviewRow[]; changedCount: number }
  | { ok: false; invalidIds: string[] };

/**
 * Compare an uploaded sheet with the current prices, like the real upload
 * review. Any cell that is not a non-negative number (stock: whole number)
 * makes the whole upload invalid and lists the offending rows.
 */
export function reviewPriceSheet(
  current: SheetRow[],
  drafts: Record<string, SheetDraft>
): SheetReview {
  const invalidIds: string[] = [];
  const rows: SheetReviewRow[] = [];
  for (const row of current) {
    const draft = drafts[row.id] ?? { price: String(row.price), stock: String(row.stock) };
    const newPrice = parseTypedNumber(draft.price);
    const newStock = parseTypedNumber(draft.stock);
    if (newPrice === null || newPrice <= 0 || newStock === null || !Number.isInteger(newStock)) {
      invalidIds.push(row.id);
      continue;
    }
    const priceChanged = newPrice !== row.price;
    const stockChanged = newStock !== row.stock;
    rows.push({
      id: row.id,
      oldPrice: row.price,
      newPrice,
      oldStock: row.stock,
      newStock,
      priceChanged,
      stockChanged,
      changed: priceChanged || stockChanged,
      bigJump: priceChanged && isBigPriceJump(row.price, newPrice),
    });
  }
  if (invalidIds.length) return { ok: false, invalidIds };
  return { ok: true, rows, changedCount: rows.filter((r) => r.changed).length };
}

/** Apply the approved review rows to the current sheet. */
export function applySheetReview(
  current: SheetRow[],
  review: SheetReviewRow[],
  approvedIds: Iterable<string>
): SheetRow[] {
  const approved = new Set(approvedIds);
  const byId = new Map(review.map((r) => [r.id, r]));
  return current.map((row) => {
    const r = byId.get(row.id);
    if (!r || !r.changed || !approved.has(row.id)) return row;
    return { ...row, price: r.newPrice, stock: r.newStock };
  });
}

/** What the supplier is owed for an order: Σ qty × unit price, whole pounds. */
export function orderPayout(lines: Array<{ qty: number; unitPrice: number }>): number {
  return Math.round(lines.reduce((sum, l) => sum + l.qty * l.unitPrice, 0));
}

// ---------------------------------------------------------------------------
// Cabin factory price list
// ---------------------------------------------------------------------------

export type MaterialGroup = "WALL" | "FLOOR" | "CEILING" | "DOOR";

export interface FactoryMaterial {
  id: string;
  group: MaterialGroup;
  /** «بقدّمها» — the factory offers this material. */
  offered: boolean;
  /** Price per m² (walls/floor/ceiling) or per door (DOOR); null = not priced. */
  price: number | null;
}

export interface CabinDesign {
  widthMm: number;
  depthMm: number;
  heightMm: number;
  doors: number;
  /** Material id chosen for each group. */
  materials: Record<MaterialGroup, string>;
}

/** The fixed sample design the demo prices: 1400×1100×2200 mm, one door. */
export const SAMPLE_CABIN: Omit<CabinDesign, "materials"> = {
  widthMm: 1400,
  depthMm: 1100,
  heightMm: 2200,
  doors: 1,
};

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Surface areas in m², rounded to 2 decimals. Walls = perimeter × height. */
export function cabinAreas(d: Pick<CabinDesign, "widthMm" | "depthMm" | "heightMm">) {
  const w = d.widthMm / 1000;
  const dp = d.depthMm / 1000;
  const h = d.heightMm / 1000;
  return {
    wall: round2(2 * (w + dp) * h),
    floor: round2(w * dp),
    ceiling: round2(w * dp),
  };
}

export type CabinLineKey = "BASE" | "EXTRA_DOORS" | MaterialGroup;

export interface CabinPriceLine {
  key: CabinLineKey;
  materialId?: string;
  /** m² for surfaces, count for doors / extra doors, 1 for base. */
  qty: number;
  unitPrice: number;
  amount: number;
}

export interface CabinMissing {
  materialId: string;
  group: MaterialGroup;
  reason: "NOT_OFFERED" | "NO_PRICE";
}

export interface CabinPrice {
  lines: CabinPriceLine[];
  total: number;
  missing: CabinMissing[];
  /** Every chosen material is offered and priced. */
  complete: boolean;
}

const GROUP_ORDER: MaterialGroup[] = ["WALL", "FLOOR", "CEILING", "DOOR"];

/**
 * Price a cabin from a factory's price list:
 *   base + extra doors × (doors − 1)
 *   + wall price × wall area + floor price × floor area
 *   + ceiling price × ceiling area + door price × doors.
 * A chosen material that is not offered or has no price is listed in
 * `missing` and contributes nothing.
 */
export function computeCabinPrice(input: {
  basePrice: number | null;
  extraDoorPrice: number | null;
  materials: FactoryMaterial[];
  design: CabinDesign;
}): CabinPrice {
  const { design } = input;
  const areas = cabinAreas(design);
  const lines: CabinPriceLine[] = [];
  const missing: CabinMissing[] = [];

  const base = Math.max(0, input.basePrice ?? 0);
  lines.push({ key: "BASE", qty: 1, unitPrice: base, amount: Math.round(base) });

  const extraDoors = Math.max(0, design.doors - 1);
  const extraDoorPrice = Math.max(0, input.extraDoorPrice ?? 0);
  lines.push({
    key: "EXTRA_DOORS",
    qty: extraDoors,
    unitPrice: extraDoorPrice,
    amount: Math.round(extraDoors * extraDoorPrice),
  });

  const byId = new Map(input.materials.map((m) => [m.id, m]));
  for (const group of GROUP_ORDER) {
    const id = design.materials[group];
    const m = byId.get(id);
    if (!m) continue;
    const qty = group === "WALL" ? areas.wall : group === "FLOOR" ? areas.floor : group === "CEILING" ? areas.ceiling : design.doors;
    if (!m.offered) {
      missing.push({ materialId: id, group, reason: "NOT_OFFERED" });
      continue;
    }
    if (m.price === null || !(m.price > 0)) {
      missing.push({ materialId: id, group, reason: "NO_PRICE" });
      continue;
    }
    lines.push({ key: group, materialId: id, qty, unitPrice: m.price, amount: Math.round(qty * m.price) });
  }

  const total = lines.reduce((s, l) => s + l.amount, 0);
  return { lines, total, missing, complete: missing.length === 0 && base > 0 };
}

/** Deposit the platform holds for a cabin order (rounded to whole pounds). */
export function depositFor(total: number, rate: number): number {
  return Math.round(Math.max(0, total) * rate);
}

/** Settling a held deposit: deposit − platform commission = net to the factory. */
export function settleDeposit(deposit: number, commissionRate: number) {
  const commission = Math.round(Math.max(0, deposit) * commissionRate);
  return { deposit, commission, net: deposit - commission };
}
