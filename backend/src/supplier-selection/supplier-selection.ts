/**
 * ONE supplier selection (docs/SUPPLIER_SELECTION.md, reorg phase 2B).
 *
 * Every path that decides which supplier fulfils an order line — checkout
 * planning, sub-order creation, the parked-sub-order retry, the legacy timeout
 * reassignment, and the admin's candidate list — calls these pure functions
 * (through SupplierSelector). There is exactly one algorithm:
 *
 *   1. The PRICED supplier: the supplier whose listing set the customer price
 *      (`OrderItem.pricedSupplierId`), paid lockedUnitCost = min(checkout
 *      price, current listing). A decision already persisted for the line
 *      (its checkout reservation, `reservedSupplierId`) is honoured first —
 *      it is this same algorithm's earlier result, and the stock is held there.
 *   2. Exactly ONE fallback: the next cheapest ELIGIBLE supplier for the line
 *      (unit cost ascending). Ties: a supplier already chosen for another line
 *      of the same order (one shipment fewer), then higher reliability, then
 *      higher effective listing score, then supplier id (deterministic).
 *   3. Nobody eligible → NEEDS_SOURCING: the line waits on an unassigned
 *      sub-order for an admin (or the parked retry).
 *
 * Eligible = every gate passes:
 *   hard  — not excluded, supplier active + verified, enough available stock
 *           (stock − reservations held for OTHER lines), unit cost ≤ the
 *           line's ceiling (Montra never sells below cost);
 *   soft  — destination in the supplier's coverage, reliability ≥ the minimum,
 *           commission balance under the credit limit.
 * An admin may override the soft gates (and choose any supplier passing the
 * hard ones) with an explicit, audited manual assignment — that is an action,
 * not a second algorithm.
 *
 * Pure: no I/O. Specs: supplier-selection.spec.ts.
 */

import { lockedUnitCost } from "../orders/priced-supplier";

/** Why a supplier holds (or would hold) a line. Persisted on SubOrderAssignment.selectionReason. */
export type SelectionReason = "PRICED" | "FALLBACK" | "MANUAL";

/** Why a candidate was skipped for a line. */
export type SkipReason =
  | "EXCLUDED"
  | "INACTIVE"
  | "NO_STOCK"
  | "ABOVE_PRICE"
  | "OUT_OF_COVERAGE"
  | "LOW_RELIABILITY"
  | "CREDIT_LIMIT";

/** Gates an admin cannot override: they break stock, the supplier's status or Montra's margin. */
export const HARD_SKIPS: ReadonlySet<SkipReason> = new Set<SkipReason>([
  "EXCLUDED",
  "INACTIVE",
  "NO_STOCK",
  "ABOVE_PRICE",
]);

export interface SelectionLine {
  /** Order item id (sub-order paths) or item id (checkout, one line per item). */
  lineId: string;
  itemId: string;
  quantity: number;
  /** Supplier whose listing set the customer price. */
  pricedSupplierId?: string | null;
  /** Its unit price at checkout (the price lock). */
  pricedSupplierPrice?: unknown;
  /** Highest unit cost Montra may pay for this line (the customer unit price). Null = no ceiling. */
  ceiling?: number | null;
  /** Supplier whose listing already holds this line's checkout reservation. */
  reservedSupplierId?: string | null;
}

export interface SupplierCandidate {
  supplierId: string;
  itemId: string;
  listingId?: string;
  listingPrice: number;
  /** Physical stock. */
  stock: number;
  /** Units reserved by checkouts (this line's own reservation included). */
  reservedStock?: number;
  isActive: boolean;
  isVerified: boolean;
  /** 0–100; null/undefined = 100 (new supplier). */
  reliabilityScore?: number | null;
  /** Commission balance has reached the supplier's effective credit limit. */
  overCreditLimit?: boolean;
  /** The order's destination zone is in the supplier's coverage. Default true. */
  coversDestination?: boolean;
  supplierScore?: number | null;
  /** Listing last update (staleness halves the tie-break score). */
  updatedAt?: Date | string | null;
  companyName?: string | null;
}

export interface SelectionPolicy {
  reliabilityMin: number;
  /** listing_stale_days; 0 disables the staleness haircut. */
  staleDays?: number;
  now?: number;
  /** Suppliers never to pick for these lines (e.g. the one an admin just withdrew). */
  excludeSupplierIds?: string[];
}

export interface CandidateEvaluation {
  supplierId: string;
  ok: boolean;
  /** First failed gate (hard gates are checked before soft ones). */
  skip?: SkipReason;
  /** What this supplier would be paid per unit (lockedUnitCost). */
  unitCost: number;
  reliability: number;
  effectiveScore: number;
  isPriced: boolean;
}

export interface LineDecision {
  lineId: string;
  itemId: string;
  /** Chosen supplier, or null when the line needs sourcing. */
  supplierId: string | null;
  reason: Exclude<SelectionReason, "MANUAL"> | null;
  unitCost: number | null;
  listingId?: string;
  needsSourcing: boolean;
  /**
   * Needs-sourcing lines only: the best supplier passing the HARD gates (soft
   * ones ignored). Checkout holds the stock there so an admin can still
   * assign it; automatic assignment never picks it.
   */
  holdSupplierId: string | null;
  holdUnitCost: number | null;
  holdListingId?: string;
  skipped: Array<{ supplierId: string; skip: SkipReason }>;
}

export interface SupplierGroup {
  supplierId: string;
  lineIds: string[];
  itemIds: string[];
  /** PRICED when every line in the group is on its priced supplier, else FALLBACK. */
  reason: Exclude<SelectionReason, "MANUAL">;
}

export interface SelectionResult {
  decisions: LineDecision[];
  groups: SupplierGroup[];
  needsSourcing: LineDecision[];
}

const num = (v: unknown): number => {
  const x = Number((v as { toString?: () => string })?.toString?.() ?? v);
  return Number.isFinite(x) ? x : 0;
};

/** Units this candidate can still give the line: free stock plus the line's own reservation on it. */
export function availableFor(line: SelectionLine, c: SupplierCandidate): number {
  const own = line.reservedSupplierId && line.reservedSupplierId === c.supplierId ? line.quantity : 0;
  return (c.stock || 0) - (c.reservedStock || 0) + own;
}

export function evaluateCandidate(
  line: SelectionLine,
  c: SupplierCandidate,
  policy: SelectionPolicy,
): CandidateEvaluation {
  const isPriced = !!line.pricedSupplierId && line.pricedSupplierId === c.supplierId;
  const unitCost = lockedUnitCost(line, c.supplierId, c.listingPrice).unit;
  const reliability = c.reliabilityScore ?? 100;
  let factor = reliability / 100;
  if ((policy.staleDays ?? 0) > 0 && c.updatedAt) {
    const ageDays = ((policy.now ?? Date.now()) - new Date(c.updatedAt).getTime()) / 86_400_000;
    if (ageDays > (policy.staleDays as number)) factor *= 0.5;
  }
  const base = { supplierId: c.supplierId, unitCost, reliability, effectiveScore: (c.supplierScore || 0) * factor, isPriced };

  let skip: SkipReason | undefined;
  if (policy.excludeSupplierIds?.includes(c.supplierId)) skip = "EXCLUDED";
  else if (!c.isActive || !c.isVerified) skip = "INACTIVE";
  else if (availableFor(line, c) < line.quantity) skip = "NO_STOCK";
  else if (line.ceiling !== null && line.ceiling !== undefined && unitCost > line.ceiling) skip = "ABOVE_PRICE";
  else if (c.coversDestination === false) skip = "OUT_OF_COVERAGE";
  else if (reliability < policy.reliabilityMin) skip = "LOW_RELIABILITY";
  else if (c.overCreditLimit) skip = "CREDIT_LIMIT";

  return skip ? { ...base, ok: false, skip } : { ...base, ok: true };
}

/** Fallback order between two eligible candidates (see header). */
function compareFallback(a: CandidateEvaluation, b: CandidateEvaluation, chosen: Set<string>): number {
  return (
    a.unitCost - b.unitCost ||
    Number(chosen.has(b.supplierId)) - Number(chosen.has(a.supplierId)) ||
    b.reliability - a.reliability ||
    b.effectiveScore - a.effectiveScore ||
    (a.supplierId < b.supplierId ? -1 : a.supplierId > b.supplierId ? 1 : 0)
  );
}

export interface RankedLine {
  /** Eligible candidates in selection order: priced first, then the fallback order. */
  eligible: CandidateEvaluation[];
  skipped: CandidateEvaluation[];
}

/** Every candidate for one line, in the order the selector would try them. */
export function rankLine(
  line: SelectionLine,
  candidates: SupplierCandidate[],
  policy: SelectionPolicy,
  alreadyChosen: Set<string> = new Set(),
): RankedLine {
  const evals = candidates
    .filter((c) => c.itemId === line.itemId)
    .map((c) => evaluateCandidate(line, c, policy));
  const eligible = evals.filter((e) => e.ok);
  const priced = eligible.filter((e) => e.isPriced);
  const rest = eligible.filter((e) => !e.isPriced).sort((a, b) => compareFallback(a, b, alreadyChosen));
  return { eligible: [...priced, ...rest], skipped: evals.filter((e) => !e.ok) };
}

/**
 * Choose a supplier for every line of one order.
 *
 * Pass 1 keeps each line on its persisted decision (checkout reservation)
 * or its priced supplier while eligible; pass 2 runs the fallback for the
 * rest, in line order, so ties lean towards suppliers already in the order.
 */
export function selectSuppliers(
  lines: SelectionLine[],
  candidates: SupplierCandidate[],
  policy: SelectionPolicy,
): SelectionResult {
  const listingOf = (supplierId: string, itemId: string) =>
    candidates.find((c) => c.supplierId === supplierId && c.itemId === itemId)?.listingId;
  const decisions = new Map<string, LineDecision>();
  const chosen = new Set<string>();
  const pending: SelectionLine[] = [];

  for (const line of lines) {
    const ranked = rankLine(line, candidates, policy);
    const kept =
      (line.reservedSupplierId && ranked.eligible.find((e) => e.supplierId === line.reservedSupplierId)) ||
      ranked.eligible.find((e) => e.isPriced);
    if (!kept) {
      pending.push(line);
      continue;
    }
    chosen.add(kept.supplierId);
    decisions.set(line.lineId, {
      lineId: line.lineId,
      itemId: line.itemId,
      supplierId: kept.supplierId,
      reason: kept.isPriced ? "PRICED" : "FALLBACK",
      unitCost: kept.unitCost,
      listingId: listingOf(kept.supplierId, line.itemId),
      needsSourcing: false,
      holdSupplierId: null,
      holdUnitCost: null,
      skipped: ranked.skipped.map((s) => ({ supplierId: s.supplierId, skip: s.skip! })),
    });
  }

  for (const line of pending) {
    const ranked = rankLine(line, candidates, policy, chosen);
    const pick = ranked.eligible[0];
    const skipped = ranked.skipped.map((s) => ({ supplierId: s.supplierId, skip: s.skip! }));
    if (pick) {
      chosen.add(pick.supplierId);
      decisions.set(line.lineId, {
        lineId: line.lineId,
        itemId: line.itemId,
        supplierId: pick.supplierId,
        reason: pick.isPriced ? "PRICED" : "FALLBACK",
        unitCost: pick.unitCost,
        listingId: listingOf(pick.supplierId, line.itemId),
        needsSourcing: false,
        holdSupplierId: null,
        holdUnitCost: null,
        skipped,
      });
      continue;
    }
    // Needs sourcing. The hold: same order, soft gates ignored.
    const hold = ranked.skipped
      .filter((s) => !HARD_SKIPS.has(s.skip!))
      .sort((a, b) => Number(b.isPriced) - Number(a.isPriced) || compareFallback(a, b, chosen))[0];
    decisions.set(line.lineId, {
      lineId: line.lineId,
      itemId: line.itemId,
      supplierId: null,
      reason: null,
      unitCost: null,
      needsSourcing: true,
      holdSupplierId: hold?.supplierId ?? null,
      holdUnitCost: hold?.unitCost ?? null,
      holdListingId: hold ? listingOf(hold.supplierId, line.itemId) : undefined,
      skipped,
    });
  }

  const ordered = lines.map((l) => decisions.get(l.lineId)!);
  const groups = new Map<string, SupplierGroup>();
  for (const d of ordered) {
    if (!d.supplierId) continue;
    const g = groups.get(d.supplierId) ?? { supplierId: d.supplierId, lineIds: [], itemIds: [], reason: "PRICED" as const };
    g.lineIds.push(d.lineId);
    g.itemIds.push(d.itemId);
    if (d.reason !== "PRICED") g.reason = "FALLBACK";
    groups.set(d.supplierId, g);
  }
  return { decisions: ordered, groups: [...groups.values()], needsSourcing: ordered.filter((d) => d.needsSourcing) };
}

export interface GroupCandidate {
  supplierId: string;
  companyName?: string | null;
  /** Passes every gate for every line. */
  eligible: boolean;
  /** Passes the hard gates for every line (an admin may still assign it). */
  assignable: boolean;
  /** Priced supplier of every line. */
  isPriced: boolean;
  reason: Exclude<SelectionReason, "MANUAL">;
  /** Σ unitCost × quantity. */
  totalCost: number;
  reliability: number;
  effectiveScore: number;
  /** Distinct failed gates across the lines. */
  skips: SkipReason[];
}

/**
 * One supplier for a whole sub-order (parked retry, timeout reassignment, the
 * admin's candidate list). The same rules applied to a group of lines: only
 * suppliers with a listing for every line; eligible first; the priced
 * supplier of every line first; then the fallback order on the total
 * (cost, reliability, score, id).
 */
export function rankSuppliersForGroup(
  lines: SelectionLine[],
  candidates: SupplierCandidate[],
  policy: SelectionPolicy,
): GroupCandidate[] {
  const bySupplier = new Map<string, SupplierCandidate[]>();
  for (const c of candidates) {
    if (!lines.some((l) => l.itemId === c.itemId)) continue;
    bySupplier.set(c.supplierId, [...(bySupplier.get(c.supplierId) ?? []), c]);
  }
  const out: GroupCandidate[] = [];
  for (const [supplierId, listings] of bySupplier) {
    const evals: CandidateEvaluation[] = [];
    let complete = true;
    for (const line of lines) {
      const c = listings.find((l) => l.itemId === line.itemId);
      if (!c) {
        complete = false;
        break;
      }
      evals.push(evaluateCandidate(line, c, policy));
    }
    if (!complete || evals.length === 0) continue;
    const skips = [...new Set(evals.filter((e) => !e.ok).map((e) => e.skip!))];
    const isPriced = evals.every((e) => e.isPriced);
    out.push({
      supplierId,
      companyName: listings[0].companyName ?? null,
      eligible: skips.length === 0,
      assignable: !skips.some((s) => HARD_SKIPS.has(s)),
      isPriced,
      reason: isPriced ? "PRICED" : "FALLBACK",
      totalCost: Math.round(lines.reduce((a, l, i) => a + evals[i].unitCost * l.quantity, 0) * 100) / 100,
      reliability: Math.min(...evals.map((e) => e.reliability)),
      effectiveScore: evals.reduce((a, e) => a + e.effectiveScore, 0) / evals.length,
      skips,
    });
  }
  const none = new Set<string>();
  return out.sort(
    (a, b) =>
      Number(b.eligible) - Number(a.eligible) ||
      Number(b.assignable) - Number(a.assignable) ||
      Number(b.isPriced) - Number(a.isPriced) ||
      compareFallback(
        { supplierId: a.supplierId, ok: true, unitCost: a.totalCost, reliability: a.reliability, effectiveScore: a.effectiveScore, isPriced: a.isPriced },
        { supplierId: b.supplierId, ok: true, unitCost: b.totalCost, reliability: b.reliability, effectiveScore: b.effectiveScore, isPriced: b.isPriced },
        none,
      ),
  );
}

// ───────────────────────────── labels (all surfaces) ─────────────────────────────

/** Admin-facing: why the supplier holds the sub-order. */
export const SELECTION_REASON_LABELS: Record<SelectionReason, { ar: string; en: string }> = {
  PRICED: { ar: "صاحب السعر المعروض للعميل", en: "Priced supplier (set the customer price)" },
  FALLBACK: { ar: "بديل: أرخص مورّد مؤهَّل متاح", en: "Fallback: next cheapest eligible supplier" },
  MANUAL: { ar: "إسناد يدوي من الإدارة", en: "Manual assignment by an admin" },
};

/** Supplier-facing: why this order came to them (never names another supplier). */
export const TRADER_SELECTION_LABELS: Record<SelectionReason, { ar: string; en: string }> = {
  PRICED: { ar: "أُسند إليك لأن سعرك هو الذي بُني عليه سعر البيع", en: "Assigned to you because your price set the selling price" },
  FALLBACK: { ar: "أُسند إليك لأنك أنسب مورّد متاح لهذا الطلب", en: "Assigned to you as the best available supplier for this order" },
  MANUAL: { ar: "أسندت إدارة المنصة هذا الطلب إليك", en: "Assigned to you by the platform team" },
};

export const SKIP_REASON_LABELS: Record<SkipReason, { ar: string; en: string }> = {
  EXCLUDED: { ar: "مستبعَد لهذا الطلب", en: "Excluded for this order" },
  INACTIVE: { ar: "حساب المورّد غير مفعَّل أو غير موثَّق", en: "Supplier inactive or unverified" },
  NO_STOCK: { ar: "المخزون المتاح لا يكفي", en: "Not enough available stock" },
  ABOVE_PRICE: { ar: "سعره أعلى من سعر البيع", en: "Costs more than the selling price" },
  OUT_OF_COVERAGE: { ar: "محافظة التوصيل خارج نطاق تغطيته", en: "Destination outside its coverage" },
  LOW_RELIABILITY: { ar: "اعتماديته أقل من الحد الأدنى", en: "Reliability below the minimum" },
  CREDIT_LIMIT: { ar: "بلغ حد الائتمان (عمولات غير مسددة)", en: "Credit limit reached (unpaid commission)" },
};

export const NEEDS_SOURCING_LABEL = { ar: "يحتاج توفير مورّد", en: "Needs sourcing" } as const;

export function isSelectionReason(v: unknown): v is SelectionReason {
  return v === "PRICED" || v === "FALLBACK" || v === "MANUAL";
}
