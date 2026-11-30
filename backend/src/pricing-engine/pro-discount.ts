/**
 * Verified pro discount («سعر الفنيين» / «سعر الشركات»).
 *
 * Owner decision (2026-11-30): a verified technician or company
 * (User.proVerifiedAt + proType) pays less for store items because MONTRA
 * WAIVES PART OF ITS OWN COMMISSION. Suppliers are never involved: they set no
 * special price and are always paid their normal supplierPrice.
 *
 * Money model this sits on (single-margin model, commissions/platform-dues.ts):
 *   regular price R = ceil(max(S + C, S × (1+m), Smax × (1+m)))
 *   where S = selected supplier price, C = banded commission on S,
 *   m = minimum_margin_rate, Smax = dearest credible supplier.
 *   Montra's revenue on a line = sale price − supplier price (OrderItem /
 *   SubOrder.adminMargin), accrued as-is. So lowering the sale price lowers
 *   Montra's recorded commission by exactly the same amount: no ledger drift.
 *
 * Pro price P:
 *   waived W   = C × pct / 100            (pct per proType, 0–100)
 *   floor F    = ceil(S × (1 + max(m, proMinMarginPct/100)))
 *   P          = min(R, max(ceil(R − W), F))
 *   - ceil keeps whole pounds (like R) and means the discount is never more
 *     than W;
 *   - F keeps at least the minimum margin over the selected supplier;
 *   - min(R, …) means a pro never pays more than the regular price.
 * The supplier ceiling for the order planner is P / (1 + max(m, proMin)), so
 * whichever supplier checkout picks still leaves Montra the minimum margin.
 *
 * Pure number math (cents) so it runs without Prisma's Decimal.
 */

export type ProType = "TECHNICIAN" | "COMPANY";

/** Admin settings (backend/src/settings/settings-registry.ts, tab "pro"). */
export const PRO_DISCOUNT_KEYS = {
  ENABLED: "pro.discountEnabled",
  TECHNICIAN_PCT: "pro.technicianCommissionWaiverPct",
  COMPANY_PCT: "pro.companyCommissionWaiverPct",
  MIN_MARGIN_PCT: "pro.minMarginPct",
  MAX_COMBINED_PCT: "pro.maxCombinedDiscountPct",
} as const;

export interface ProDiscountSettings {
  enabled: boolean;
  /** % of Montra's commission waived for verified technicians (0–100). */
  technicianPct: number;
  /** % of Montra's commission waived for verified companies (0–100). */
  companyPct: number;
  /** Minimum Montra margin on a pro sale, % of the supplier price (0–100). */
  minMarginPct: number;
  /** Max pro + loyalty discount together, % of the regular items total (0 = no extra cap). */
  maxCombinedPct: number;
}

export const DEFAULT_PRO_DISCOUNT_SETTINGS: ProDiscountSettings = {
  enabled: false,
  technicianPct: 0,
  companyPct: 0,
  minMarginPct: 0,
  maxCombinedPct: 0,
};

function pct(raw: string | null | undefined): number {
  if (raw === null || raw === undefined || String(raw).trim() === "") return 0;
  const n = Number(String(raw).trim());
  if (!Number.isFinite(n)) return 0;
  return Math.min(100, Math.max(0, n));
}

export function parseBooleanSetting(raw: string | null | undefined): boolean {
  const v = String(raw ?? "").trim().toLowerCase();
  return v === "1" || v === "true" || v === "yes" || v === "on";
}

/** Settings from stored values (missing/invalid → off / 0). */
export function parseProDiscountSettings(
  values: Record<string, string | null | undefined>,
): ProDiscountSettings {
  return {
    enabled: parseBooleanSetting(values[PRO_DISCOUNT_KEYS.ENABLED]),
    technicianPct: pct(values[PRO_DISCOUNT_KEYS.TECHNICIAN_PCT]),
    companyPct: pct(values[PRO_DISCOUNT_KEYS.COMPANY_PCT]),
    minMarginPct: pct(values[PRO_DISCOUNT_KEYS.MIN_MARGIN_PCT]),
    maxCombinedPct: pct(values[PRO_DISCOUNT_KEYS.MAX_COMBINED_PCT]),
  };
}

/** % of commission waived for this customer; 0 for guests/unverified/disabled. */
export function proWaiverPct(settings: ProDiscountSettings, proType: ProType | null | undefined): number {
  if (!settings.enabled || !proType) return 0;
  if (proType === "TECHNICIAN") return settings.technicianPct;
  if (proType === "COMPANY") return settings.companyPct;
  return 0;
}

/** The verified pro type of a user row, or null (unverified / no type). */
export function verifiedProType(
  user: { proVerifiedAt?: Date | string | null; proType?: string | null } | null | undefined,
): ProType | null {
  if (!user?.proVerifiedAt) return null;
  return user.proType === "TECHNICIAN" || user.proType === "COMPANY" ? user.proType : null;
}

export interface ProPriceInput {
  /** Regular customer price R (whole pounds, from the engine). */
  regularPrice: number;
  /** Selected supplier price S. */
  supplierPrice: number;
  /** Montra's configured (banded) commission C on S. */
  commission: number;
  /** % of C waived (0–100). */
  waiverPct: number;
  /** Engine minimum_margin_rate (fraction, e.g. 0.01). */
  minimumMarginRate: number;
  /** Pro minimum margin, % of S (0–100); the stricter of the two applies. */
  proMinMarginPct: number;
}

export interface ProPriceResult {
  /** Price the pro pays (≤ regularPrice). */
  price: number;
  regularPrice: number;
  /** regularPrice − price (per unit). */
  discount: number;
  /** % of commission waived that was configured. */
  waiverPct: number;
  /** Montra's margin per unit vs the selected supplier, before/after. */
  commissionBefore: number;
  commissionAfter: number;
  /** Highest supplier price the order planner may pick for this price. */
  supplierCeiling: number;
}

const cents = (v: number) => Math.round(v * 100);
const EPS = 1e-6;

/**
 * Pro price for one item, or null when no discount applies (0%, nothing to
 * waive, or the minimum-margin floor already equals the regular price).
 */
export function computeProPrice(input: ProPriceInput): ProPriceResult | null {
  const { regularPrice, supplierPrice, commission } = input;
  const waiverPct = Math.min(100, Math.max(0, Number(input.waiverPct) || 0));
  if (!(waiverPct > 0)) return null;
  if (!Number.isFinite(regularPrice) || !Number.isFinite(supplierPrice) || !Number.isFinite(commission)) return null;
  if (regularPrice <= 0 || supplierPrice <= 0 || commission <= 0) return null;

  const floorRate = Math.max(
    Math.max(0, Number(input.minimumMarginRate) || 0),
    Math.min(100, Math.max(0, Number(input.proMinMarginPct) || 0)) / 100,
  );

  const regularC = cents(regularPrice);
  // Floor the waived amount to a cent so the discount can never exceed it.
  const waivedC = Math.floor(cents(commission) * waiverPct / 100 + EPS);
  const candidate = Math.ceil((regularC - waivedC) / 100 - EPS);
  const floor = Math.ceil((supplierPrice * (1 + floorRate)) - EPS);
  const price = Math.min(regularPrice, Math.max(candidate, floor));
  if (price >= regularPrice) return null;

  // price ≥ S × (1 + floorRate), so the selected supplier always fits; max()
  // only absorbs a cent of float noise.
  const supplierCeiling = Math.max(supplierPrice, Math.floor(cents(price / (1 + floorRate)) + EPS) / 100);
  return {
    price,
    regularPrice,
    discount: (regularC - cents(price)) / 100,
    waiverPct,
    commissionBefore: (regularC - cents(supplierPrice)) / 100,
    commissionAfter: (cents(price) - cents(supplierPrice)) / 100,
    supplierCeiling,
  };
}

export interface CombinedDiscountInput {
  /** Loyalty discount the loyalty service granted (already under its own guards). */
  loyaltyDiscount: number;
  /** Σ (regular − pro price) × qty on the order. */
  proDiscount: number;
  /** Σ regular price × qty (what a non-pro customer would pay for the items). */
  regularTotal: number;
  /** Montra's margin on the order after the pro discount, before loyalty. */
  marginAfterPro: number;
  /** Σ supplier price × qty. */
  supplierCost: number;
  maxCombinedPct: number;
  minMarginPct: number;
}

/**
 * A verified pro can also have a loyalty discount: both stack (e.g. 1% pro +
 * 1% points), within two limits set by the admin:
 * - pro + loyalty together never exceed `maxCombinedPct` of the regular items
 *   total (0 = no extra cap);
 * - Montra keeps at least `minMarginPct` of the supplier cost after both.
 * Only the loyalty part is reduced: the pro price is already final per item
 * (and shown to the customer). Returns the loyalty discount to apply, ≥ 0,
 * rounded down to the cent.
 */
export function capLoyaltyForPro(input: CombinedDiscountInput): number {
  const loyalty = Math.max(0, Number(input.loyaltyDiscount) || 0);
  if (loyalty === 0) return 0;
  let allowed = loyalty;
  const maxPct = Math.min(100, Math.max(0, Number(input.maxCombinedPct) || 0));
  if (maxPct > 0) {
    allowed = Math.min(allowed, (Math.max(0, input.regularTotal) * maxPct) / 100 - Math.max(0, input.proDiscount));
  }
  const minPct = Math.min(100, Math.max(0, Number(input.minMarginPct) || 0));
  if (minPct > 0) {
    allowed = Math.min(allowed, input.marginAfterPro - (Math.max(0, input.supplierCost) * minPct) / 100);
  }
  return Math.max(0, Math.floor(cents(allowed) + EPS) / 100);
}

/**
 * Everything the pro price of a whole list needs, resolved ONCE per request
 * (the customer's verified type + the admin settings), so a catalogue page
 * prices each item the regular way and only overlays the pro price on top —
 * no extra query per item. Null when no pro discount can apply (guest,
 * unverified, discount disabled, or 0% for this type).
 */
export interface ProPricingContext {
  proType: ProType;
  waiverPct: number;
  minimumMarginRate: number;
  proMinMarginPct: number;
}

export function buildProPricingContext(
  proType: ProType | null | undefined,
  settings: ProDiscountSettings,
  minimumMarginRate: number,
): ProPricingContext | null {
  if (!proType) return null;
  const waiverPct = proWaiverPct(settings, proType);
  if (!(waiverPct > 0)) return null;
  return { proType, waiverPct, minimumMarginRate, proMinMarginPct: settings.minMarginPct };
}

/**
 * Pro price for an already-computed regular price (finalPrice plus the
 * selected supplier price and commission the engine returns), or null when no
 * discount applies or the regular result is unpriceable (no stock / no
 * selected supplier). Same math as checkout (computeProPrice).
 */
export function overlayProPrice(
  regular: { finalPrice: number; internalSupplierPrice?: number; commission?: number },
  ctx: ProPricingContext | null | undefined,
): ProPriceResult | null {
  if (!ctx) return null;
  if (regular.internalSupplierPrice === undefined || regular.commission === undefined) return null;
  return computeProPrice({
    regularPrice: regular.finalPrice,
    supplierPrice: regular.internalSupplierPrice,
    commission: regular.commission,
    waiverPct: ctx.waiverPct,
    minimumMarginRate: ctx.minimumMarginRate,
    proMinMarginPct: ctx.proMinMarginPct,
  });
}
