import { PrismaService } from "../prisma/prisma.service";

/**
 * Central registry of business-policy SystemSetting keys.
 * All are numeric strings stored in SystemSetting.value.
 */
export const POLICY_KEYS = {
  /** Default max outstanding commission balance (EGP) before a trader stops receiving new assignments. 0 = disabled. */
  CREDIT_LIMIT_DEFAULT: "credit_limit_default_egp",
  /** Commission rate applied to project (RFQ) offers, e.g. 0.03 = 3%. Falls back to platform_commission_rate. */
  PROJECT_COMMISSION_RATE: "project_commission_rate",
  /** Commission rate (percent points, e.g. 4 = 4%) for Design-Your-Cabin orders. */
  CABIN_COMMISSION_RATE: "cabin_commission_rate",
  /** Mandatory deposit fraction for cabin orders, e.g. 0.4 = 40%. 0 = deposits disabled. */
  CABIN_DEPOSIT_PERCENT: "cabin_deposit_percent",
  /** Return window in days from delivery confirmation. */
  RETURN_WINDOW_DAYS: "return_window_days",
  /** Listings not updated for this many days get a staleness penalty in assignment ranking. 0 = disabled. */
  LISTING_STALE_DAYS: "listing_stale_days",
  /** Traders below this reliability score (0-100) are excluded from automatic assignment. */
  RELIABILITY_MIN_SCORE: "reliability_min_score",
  /** COD cap (EGP) for a customer with zero delivered orders. 0 = COD caps disabled. */
  COD_CAP_NEW_CUSTOMER: "cod_cap_new_customer_egp",
  /** COD cap increase (EGP) per successfully delivered order. */
  COD_CAP_STEP: "cod_cap_step_egp",
  /** Absolute COD cap ceiling (EGP) regardless of history. */
  COD_CAP_MAX: "cod_cap_max_egp",
  /** Customer-caused delivery failures before ordering is auto-blocked. 0 = never block. */
  CUSTOMER_FAILED_DELIVERY_BLOCK_THRESHOLD: "customer_failed_delivery_block_threshold",
  /** Customer-caused delivery failures before the account shows a WARNING trust status. */
  CUSTOMER_FAILED_DELIVERY_WARNING_THRESHOLD: "customer_failed_delivery_warning_threshold",
  /** Deposit fraction for orders over the COD cap, e.g. 0.25 = 25%. 0 = reject over-cap orders instead. */
  ORDER_DEPOSIT_PERCENT: "order_deposit_percent",
} as const;

export const POLICY_DEFAULTS: Record<string, number> = {
  [POLICY_KEYS.CREDIT_LIMIT_DEFAULT]: 30000,
  [POLICY_KEYS.PROJECT_COMMISSION_RATE]: 0.03,
  [POLICY_KEYS.CABIN_COMMISSION_RATE]: 4, // percent points (cabin pricing uses rate/100)
  [POLICY_KEYS.CABIN_DEPOSIT_PERCENT]: 0.4,
  [POLICY_KEYS.RETURN_WINDOW_DAYS]: 14,
  [POLICY_KEYS.LISTING_STALE_DAYS]: 30,
  [POLICY_KEYS.RELIABILITY_MIN_SCORE]: 30,
  [POLICY_KEYS.COD_CAP_NEW_CUSTOMER]: 20000,
  [POLICY_KEYS.COD_CAP_STEP]: 10000,
  [POLICY_KEYS.COD_CAP_MAX]: 200000,
  [POLICY_KEYS.CUSTOMER_FAILED_DELIVERY_BLOCK_THRESHOLD]: 3,
  [POLICY_KEYS.CUSTOMER_FAILED_DELIVERY_WARNING_THRESHOLD]: 2,
  [POLICY_KEYS.ORDER_DEPOSIT_PERCENT]: 0.25,
};

/** Read a numeric SystemSetting with a fallback default. */
export async function getNumericSetting(
  prisma: PrismaService,
  key: string,
  fallback?: number
): Promise<number> {
  const row = await prisma.systemSetting.findUnique({ where: { key } });
  if (!row) return fallback ?? POLICY_DEFAULTS[key] ?? 0;
  const parsed = parseFloat(row.value);
  return Number.isFinite(parsed) ? parsed : (fallback ?? POLICY_DEFAULTS[key] ?? 0);
}

/** Read several numeric settings in one query. */
export async function getNumericSettings(
  prisma: PrismaService,
  keys: string[]
): Promise<Record<string, number>> {
  const rows = await prisma.systemSetting.findMany({ where: { key: { in: keys } } });
  const byKey = new Map(rows.map((r) => [r.key, r.value]));
  const result: Record<string, number> = {};
  for (const key of keys) {
    const raw = byKey.get(key);
    const parsed = raw !== undefined ? parseFloat(raw) : NaN;
    result[key] = Number.isFinite(parsed) ? parsed : (POLICY_DEFAULTS[key] ?? 0);
  }
  return result;
}

/**
 * Effective credit limit for a trader:
 *  - trader.creditLimit === 0  → unlimited (explicitly exempted)
 *  - trader.creditLimit > 0    → that value
 *  - trader.creditLimit == null → global default (0 = feature disabled)
 * Returns Infinity when unlimited/disabled.
 */
export function effectiveCreditLimit(
  traderCreditLimit: number | null | undefined,
  globalDefault: number
): number {
  if (traderCreditLimit === 0) return Infinity;
  if (traderCreditLimit != null && traderCreditLimit > 0) return traderCreditLimit;
  return globalDefault > 0 ? globalDefault : Infinity;
}
