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
  /** How many manufacturers a cabin order may be offered to, in order, before it escalates. */
  CABIN_CHAIN_SIZE: "cabin_chain_size",
  /**
   * A chain member may cost at most this many percent more than the winner.
   * The customer price is built from the worst cost in the chain, so without this
   * cap one expensive fallback would inflate every quote.
   */
  CABIN_CHAIN_MAX_SPREAD_PERCENT: "cabin_chain_max_spread_percent",
  /** Hours a manufacturer has to accept or refuse a cabin order before it moves on. */
  CABIN_ASSIGN_TIMEOUT_HOURS: "cabin_assign_timeout_hours",
  /** Assignment score weights. Relative, not required to sum to 1. */
  CABIN_WEIGHT_PRICE: "cabin_weight_price",
  CABIN_WEIGHT_RELIABILITY: "cabin_weight_reliability",
  CABIN_WEIGHT_LEADTIME: "cabin_weight_leadtime",
  CABIN_WEIGHT_CAPACITY: "cabin_weight_capacity",
  CABIN_WEIGHT_RATING: "cabin_weight_rating",
  /** Return window in days from delivery confirmation. */
  RETURN_WINDOW_DAYS: "return_window_days",
  /** Listings not updated for this many days get a staleness penalty in assignment ranking. 0 = disabled. */
  LISTING_STALE_DAYS: "listing_stale_days",
  /** Traders below this reliability score (0-100) are excluded from automatic assignment. */
  RELIABILITY_MIN_SCORE: "reliability_min_score",
  /** Customer-fault delivery failures before the customer is flagged WARNING. 0 = disabled. */
  CUSTOMER_FAILED_WARNING_THRESHOLD: "customer_failed_warning_threshold",
  /** Customer-fault delivery failures before the customer is auto-BLOCKED. 0 = disabled. */
  CUSTOMER_FAILED_BLOCK_THRESHOLD: "customer_failed_block_threshold",
  /** 1 = cash orders above the COD cap wait for a deposit; 0 = never ask for one. */
  ORDER_DEPOSIT_ENABLED: "order_deposit_enabled",
  /** Base COD cap (EGP) for a customer with no delivered orders. 0 = caps disabled. */
  COD_CAP_BASE: "cod_cap_base_egp",
  /** COD cap increase (EGP) per successfully delivered order. */
  COD_CAP_INCREMENT: "cod_cap_increment_egp",
  /** Upper bound for the tiered COD cap (EGP). 0 = no upper bound. */
  COD_CAP_MAX: "cod_cap_max_egp",
  /** Deposit fraction required on orders above the COD cap, e.g. 0.25 = 25%. */
  ORDER_DEPOSIT_PERCENT: "order_deposit_percent",
  /**
   * Platform bank/InstaPay details shown to customers paying a cabin deposit.
   * JSON value: { bankName, accountName, accountNumber, iban, instapay }.
   * Read with getJsonSetting (not numeric).
   */
  PLATFORM_BANK_DETAILS: "platform_bank_details",
  /** EGP penalty deducted from wallet when a delivery fails due to customer fault. 0 = auto-penalty disabled. */
  WALLET_PENALTY_FAILED_DELIVERY: "wallet_penalty_failed_delivery_egp",
  /**
   * How long a deposit-held order waits for the customer's transfer before it
   * is auto-cancelled and the supplier's reserved stock is released. 0 =
   * never expire (reservations then leak indefinitely).
   */
  ORDER_DEPOSIT_HOLD_HOURS: "order_deposit_hold_hours",
} as const;

export const POLICY_DEFAULTS: Record<string, number> = {
  [POLICY_KEYS.CREDIT_LIMIT_DEFAULT]: 30000,
  [POLICY_KEYS.PROJECT_COMMISSION_RATE]: 0.03,
  [POLICY_KEYS.CABIN_COMMISSION_RATE]: 4, // percent points (cabin pricing uses rate/100)
  [POLICY_KEYS.CABIN_DEPOSIT_PERCENT]: 0.4,
  [POLICY_KEYS.CABIN_CHAIN_SIZE]: 4,
  [POLICY_KEYS.CABIN_CHAIN_MAX_SPREAD_PERCENT]: 15,
  [POLICY_KEYS.CABIN_ASSIGN_TIMEOUT_HOURS]: 24,
  [POLICY_KEYS.CABIN_WEIGHT_PRICE]: 0.45,
  [POLICY_KEYS.CABIN_WEIGHT_RELIABILITY]: 0.2,
  [POLICY_KEYS.CABIN_WEIGHT_LEADTIME]: 0.15,
  [POLICY_KEYS.CABIN_WEIGHT_CAPACITY]: 0.1,
  [POLICY_KEYS.CABIN_WEIGHT_RATING]: 0.1,
  [POLICY_KEYS.RETURN_WINDOW_DAYS]: 14,
  [POLICY_KEYS.ORDER_DEPOSIT_HOLD_HOURS]: 72,
  [POLICY_KEYS.LISTING_STALE_DAYS]: 30,
  [POLICY_KEYS.RELIABILITY_MIN_SCORE]: 30,
  [POLICY_KEYS.CUSTOMER_FAILED_WARNING_THRESHOLD]: 2,
  [POLICY_KEYS.CUSTOMER_FAILED_BLOCK_THRESHOLD]: 3,
  [POLICY_KEYS.ORDER_DEPOSIT_ENABLED]: 1,
  [POLICY_KEYS.COD_CAP_BASE]: 15000,
  [POLICY_KEYS.COD_CAP_INCREMENT]: 10000,
  [POLICY_KEYS.COD_CAP_MAX]: 200000,
  [POLICY_KEYS.ORDER_DEPOSIT_PERCENT]: 0.25,
  [POLICY_KEYS.WALLET_PENALTY_FAILED_DELIVERY]: 0,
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

/** Read a JSON-valued SystemSetting, returning the parsed object or null. */
export async function getJsonSetting<T = any>(
  prisma: PrismaService,
  key: string
): Promise<T | null> {
  const row = await prisma.systemSetting.findUnique({ where: { key } });
  if (!row || !row.value) return null;
  try {
    return JSON.parse(row.value) as T;
  } catch {
    return null;
  }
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
