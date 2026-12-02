/**
 * THE commission resolver (docs/MONEY.md, reorg phase 2A).
 *
 * Every rate Montra charges on a store item comes from here:
 *   - the banded (degressive, marginal) commission 5% / 3% / 1.5% on the
 *     selected supplier price (SystemSetting `commission_bands`);
 *   - its legacy fallback, a flat rate with a per-unit cap, used only while the
 *     bands row exists but holds an invalid value;
 *   - the minimum margin rate the customer price must clear;
 *   - the verified-pro waiver (a share of that commission given back to
 *     technicians / companies, capped by the pro minimum margin and the
 *     combined pro + loyalty cap — math in ./pro-discount.ts).
 *
 * Consumers: PricingEngineService (customer price; orders, sub-orders,
 * invoices and reports all inherit the numbers it returns), AdminService
 * pricing settings (preview examples). Nothing else may read the
 * `commission_*` settings or a trader's own rate columns.
 *
 * Cabin commission is a separate, explicitly named source at the bottom of
 * this file (cabinCommissionRatePercent / cabinManufacturerQuoteRatePercent):
 * cabins are priced off the worst chain member + the cabin rate, never off
 * the store bands.
 *
 * Pure number math, no Prisma import, so specs run without a database.
 */
import {
  COMMISSION_BANDS_KEY,
  CommissionBand,
  DEFAULT_COMMISSION_BANDS,
  calculateBandedCommission,
  parseCommissionBands,
} from "./commission-bands";
import {
  PRO_DISCOUNT_KEYS,
  ProDiscountSettings,
  ProType,
  parseProDiscountSettings,
  proWaiverPct,
} from "./pro-discount";

export const COMMISSION_SETTING_KEYS = {
  BANDS: COMMISSION_BANDS_KEY,
  FLAT_RATE: "commission_rate",
  FLAT_CAP_EGP: "commission_max_cap_egp",
  MINIMUM_MARGIN_RATE: "minimum_margin_rate",
} as const;

/** Defaults the engine has always used when a row is missing. */
export const COMMISSION_DEFAULTS = {
  FLAT_RATE: 0.03,
  FLAT_CAP_EGP: 1000,
  MINIMUM_MARGIN_RATE: 0.01,
} as const;

export type CommissionScheme =
  | { kind: "BANDED"; bands: CommissionBand[] }
  | { kind: "FLAT_CAPPED"; rate: number; maxCap: number };

export interface CommissionSettingsRaw {
  /** Raw `commission_bands` value; undefined/null = no row. */
  bands?: string | null;
  /** True when the `commission_bands` row exists (even with an invalid value). */
  bandsRowExists: boolean;
  flatRate?: string | null;
  flatCap?: string | null;
  minimumMarginRate?: string | null;
}

function finiteOr(raw: string | null | undefined, fallback: number): number {
  if (raw === null || raw === undefined) return fallback;
  const n = parseFloat(String(raw));
  return Number.isFinite(n) ? n : fallback;
}

/**
 * Which scheme is live:
 *   - bands row missing        → default bands (the engine creates the row);
 *   - bands row valid          → those bands;
 *   - bands row invalid/blank  → legacy flat rate + cap.
 */
export function resolveCommissionScheme(raw: CommissionSettingsRaw): CommissionScheme {
  if (!raw.bandsRowExists) return { kind: "BANDED", bands: DEFAULT_COMMISSION_BANDS };
  const parsed = parseCommissionBands(raw.bands);
  if (parsed) return { kind: "BANDED", bands: parsed };
  return {
    kind: "FLAT_CAPPED",
    rate: finiteOr(raw.flatRate, COMMISSION_DEFAULTS.FLAT_RATE),
    maxCap: finiteOr(raw.flatCap, COMMISSION_DEFAULTS.FLAT_CAP_EGP),
  };
}

export function resolveMinimumMarginRate(raw: string | null | undefined): number {
  return finiteOr(raw, COMMISSION_DEFAULTS.MINIMUM_MARGIN_RATE);
}

/** Montra's commission C on one unit at supplier price S (EGP, unrounded). */
export function commissionForSupplierPrice(supplierPrice: number, scheme: CommissionScheme): number {
  if (!Number.isFinite(supplierPrice) || supplierPrice <= 0) return 0;
  if (scheme.kind === "BANDED") return calculateBandedCommission(supplierPrice, scheme.bands);
  return Math.min(supplierPrice * scheme.rate, scheme.maxCap);
}

/** Effective rate C / S (fraction). With bands it falls as S grows. */
export function effectiveCommissionRate(supplierPrice: number, scheme: CommissionScheme): number {
  if (!Number.isFinite(supplierPrice) || supplierPrice <= 0) {
    return scheme.kind === "FLAT_CAPPED" ? scheme.rate : scheme.bands[0]?.rate ?? 0;
  }
  return commissionForSupplierPrice(supplierPrice, scheme) / supplierPrice;
}

export interface CommissionPolicy {
  scheme: CommissionScheme;
  minimumMarginRate: number;
  pro: ProDiscountSettings;
}

/** Every SystemSetting key the policy reads (one findMany). */
export const COMMISSION_POLICY_KEYS: string[] = [
  COMMISSION_SETTING_KEYS.BANDS,
  COMMISSION_SETTING_KEYS.FLAT_RATE,
  COMMISSION_SETTING_KEYS.FLAT_CAP_EGP,
  COMMISSION_SETTING_KEYS.MINIMUM_MARGIN_RATE,
  ...Object.values(PRO_DISCOUNT_KEYS),
];

/** Build the policy from SystemSetting rows (key → value; a missing key = no row). */
export function buildCommissionPolicy(rows: Map<string, string> | Record<string, string>): CommissionPolicy {
  const get = (k: string): string | undefined =>
    rows instanceof Map ? rows.get(k) : (rows as Record<string, string>)[k];
  const has = (k: string): boolean => (rows instanceof Map ? rows.has(k) : k in rows);
  const pro: Record<string, string | undefined> = {};
  for (const k of Object.values(PRO_DISCOUNT_KEYS)) pro[k] = get(k);
  return {
    scheme: resolveCommissionScheme({
      bands: get(COMMISSION_SETTING_KEYS.BANDS),
      bandsRowExists: has(COMMISSION_SETTING_KEYS.BANDS),
      flatRate: get(COMMISSION_SETTING_KEYS.FLAT_RATE),
      flatCap: get(COMMISSION_SETTING_KEYS.FLAT_CAP_EGP),
    }),
    minimumMarginRate: resolveMinimumMarginRate(get(COMMISSION_SETTING_KEYS.MINIMUM_MARGIN_RATE)),
    pro: parseProDiscountSettings(pro),
  };
}

/** % of Montra's commission waived for this customer (0 for guests / unverified / disabled). */
export function resolveProWaiverPct(policy: CommissionPolicy, proType: ProType | null | undefined): number {
  return proWaiverPct(policy.pro, proType);
}

// ───────────────────────────── Cabin (separate source) ─────────────────────────────

/** SystemSetting key of the cabin commission, percent points (4 = 4%). */
export const CABIN_COMMISSION_RATE_KEY = "cabin_commission_rate";
export const CABIN_COMMISSION_DEFAULT_PERCENT = 4;
/** Legacy fallback of the per-manufacturer cabin quote (TraderProfile.defaultCommissionRate default). */
export const CABIN_LEGACY_MANUFACTURER_DEFAULT_PERCENT = 2.5;

/**
 * Cabin market quote (CabinMarketPricingService): the setting, nothing else.
 * The customer price must not depend on which manufacturer wins, so no
 * per-manufacturer rate is ever applied here.
 */
export function cabinCommissionRatePercent(settingPercent: number | null | undefined): number {
  const n = Number(settingPercent);
  return Number.isFinite(n) && settingPercent !== null && settingPercent !== undefined
    ? n
    : CABIN_COMMISSION_DEFAULT_PERCENT;
}

/**
 * Legacy single-manufacturer cabin quote (CabinPricingService, public
 * /cabin/.../quote): manufacturer VIP rate > cabin setting (when > 0) >
 * manufacturer default > 2.5. Kept as-is for identical numbers; see
 * docs/MONEY.md "Flagged" for why it differs from the market quote.
 */
export function cabinManufacturerQuoteRatePercent(
  manufacturer: { customCommissionRate: number | null; defaultCommissionRate: number | null },
  settingPercent: number,
): number {
  if (manufacturer.customCommissionRate !== null && manufacturer.customCommissionRate !== undefined) {
    return manufacturer.customCommissionRate;
  }
  if (settingPercent > 0) return settingPercent;
  return manufacturer.defaultCommissionRate ?? CABIN_LEGACY_MANUFACTURER_DEFAULT_PERCENT;
}
