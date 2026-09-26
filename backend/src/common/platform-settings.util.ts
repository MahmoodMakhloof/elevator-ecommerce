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
  /** 1 = a customer may pay a deposit instead of the whole total; 0 = full transfer only. */
  ORDER_DEPOSIT_ENABLED: "order_deposit_enabled",
  /** Base COD cap (EGP) for a customer with no delivered orders. 0 = caps disabled. */
  COD_CAP_BASE: "cod_cap_base_egp",
  /** COD cap increase (EGP) per successfully delivered order. */
  COD_CAP_INCREMENT: "cod_cap_increment_egp",
  /** Upper bound for the tiered COD cap (EGP). 0 = no upper bound. */
  COD_CAP_MAX: "cod_cap_max_egp",
  /** Deposit fraction of the order total when the customer picks DEPOSIT, e.g. 0.25 = 25%. */
  ORDER_DEPOSIT_PERCENT: "order_deposit_percent",
  /**
   * Platform bank/InstaPay details shown to anyone who has to transfer money to
   * the platform: a customer paying a cabin or order deposit, a customer topping
   * up their wallet, a supplier settling a commission invoice.
   *
   * JSON value, see PlatformBankDetails:
   *   { bankName, accountName, accountNumber, iban, instapay, instapayLink, notes }
   * Read with getPlatformBankDetails (never raw — it normalises and reports
   * whether the account is actually usable).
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

// ───────────────────────── Platform bank details ─────────────────────────

/**
 * Where money is transferred to the platform. One record, edited by an admin in
 * system settings, read by every "pay us" screen (cabin deposit, order deposit
 * / full bank transfer, wallet top-up, supplier settling a commission invoice).
 */
export interface PlatformBankDetails {
  bankName: string;
  accountName: string;
  accountNumber: string;
  iban: string;
  instapay: string;
  /**
   * InstaPay payment link (https://ipn.eg/S/<alias>/instapay/<code>). Rendered
   * as a "pay now" button and a QR code, so it is "" unless it passed
   * isValidInstapayLink.
   */
  instapayLink: string;
  /** Free-text instructions, e.g. "اكتب رقم الطلب في خانة الملاحظات". */
  notes: string;
  /**
   * True when the three fields a customer cannot transfer without are filled.
   * Screens show the empty state instead of half a bank account when false.
   */
  isConfigured: boolean;
}

/** Every field an admin can fill, in display order. */
export const PLATFORM_BANK_FIELDS = [
  "bankName",
  "accountName",
  "accountNumber",
  "iban",
  "instapay",
  "instapayLink",
  "notes",
] as const;

/**
 * Without these three nobody can make a transfer, so a record missing any of
 * them counts as "not configured" and the screens keep their empty state
 * rather than showing a half-filled account someone might try to pay into.
 */
export const PLATFORM_BANK_REQUIRED_FIELDS = [
  "bankName",
  "accountName",
  "accountNumber",
] as const;

const asTrimmedString = (value: unknown): string =>
  typeof value === "string" ? value.trim() : typeof value === "number" ? String(value) : "";

// ───────────────────────── InstaPay payment link ─────────────────────────

const INSTAPAY_LINK_HOST = "ipn.eg";
const INSTAPAY_DOMAIN_SUFFIX = ".instapay.com.eg";
const INSTAPAY_LINK_MAX_LENGTH = 500;

/**
 * True only for an https InstaPay payment link such as
 * https://ipn.eg/S/montra/instapay/AbC123. Every "pay us" screen turns this
 * setting into a button and a QR code, so a tampered row must never become a
 * phishing link: http, javascript:, credentials in the URL, custom ports and
 * look-alike hosts (ipn.eg.evil.com) are all refused.
 */
export function isValidInstapayLink(url: string): boolean {
  if (typeof url !== "string") return false;
  const trimmed = url.trim();
  if (trimmed === "" || trimmed.length > INSTAPAY_LINK_MAX_LENGTH) return false;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:") return false;
  if (parsed.username || parsed.password || parsed.port) return false;
  const host = parsed.hostname.toLowerCase();
  return host === INSTAPAY_LINK_HOST || host.endsWith(INSTAPAY_DOMAIN_SUFFIX);
}

/**
 * Normalise whatever is stored into the shape every screen expects: all fields
 * present as strings, unknown keys dropped, and `isConfigured` telling the
 * caller whether it is safe to show. Returns null when nothing is filled at
 * all, which is the honest empty state — «بيانات الدفع غير متوفرة حاليًا».
 */
export function normalizePlatformBankDetails(raw: unknown): PlatformBankDetails | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const source = raw as Record<string, unknown>;
  const details = {} as PlatformBankDetails;
  let anyFilled = false;
  for (const field of PLATFORM_BANK_FIELDS) {
    let value = asTrimmedString(source[field]);
    // A stored link that is not a real InstaPay link is dropped on read, so a
    // tampered row can never reach a customer as a "pay now" button.
    if (field === "instapayLink" && value !== "" && !isValidInstapayLink(value)) value = "";
    details[field] = value;
    if (value !== "") anyFilled = true;
  }
  if (!anyFilled) return null;
  details.isConfigured = PLATFORM_BANK_REQUIRED_FIELDS.every((field) => details[field] !== "");
  return details;
}

/**
 * Validate an admin's `platform_bank_details` value before it is stored.
 * Returns the JSON string to persist ("" clears the setting).
 * Throws a plain Error with an Arabic message the settings screen can show.
 */
export function validatePlatformBankDetailsValue(value: string): string {
  const trimmed = (value ?? "").trim();
  if (trimmed === "" || trimmed === "{}" || trimmed === "null") return "";
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw new Error("بيانات حساب المنصة لازم تتبعت كـ JSON صالح");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("بيانات حساب المنصة لازم تكون كائن JSON");
  }
  const source = parsed as Record<string, unknown>;
  for (const key of Object.keys(source)) {
    if (!(PLATFORM_BANK_FIELDS as readonly string[]).includes(key)) {
      throw new Error(
        `حقل غير معروف في بيانات حساب المنصة: ${key}. المسموح: ${PLATFORM_BANK_FIELDS.join(", ")}`
      );
    }
    const raw = source[key];
    if (raw !== null && raw !== undefined && typeof raw !== "string" && typeof raw !== "number") {
      throw new Error(`حقل ${key} في بيانات حساب المنصة لازم يكون نص`);
    }
  }
  const link = asTrimmedString(source.instapayLink);
  if (link !== "" && !isValidInstapayLink(link)) {
    throw new Error("رابط إنستاباي لازم يكون رابط https من ipn.eg أو instapay.com.eg");
  }
  const normalized = normalizePlatformBankDetails(source);
  if (!normalized) return "";
  const { isConfigured: _ignored, ...fields } = normalized;
  return JSON.stringify(fields);
}

/**
 * The platform's payment details, normalised. Null when no admin has filled
 * them in yet — callers must render an empty state, never a blank account.
 */
export async function getPlatformBankDetails(
  prisma: PrismaService
): Promise<PlatformBankDetails | null> {
  return normalizePlatformBankDetails(await getJsonSetting(prisma, POLICY_KEYS.PLATFORM_BANK_DETAILS));
}

// ───────────────────────── Order deposit policy ─────────────────────────

/** A partial deposit never reaches 100%: settleDeposit reads depositPercent >= 1 as "paid in full". */
export const MAX_ORDER_DEPOSIT_PERCENT = 0.99;

export interface OrderDepositPolicy {
  /** True when a customer may pay a deposit instead of the whole total. */
  enabled: boolean;
  /** Fraction of the order total, clamped to (0, 0.99]. 0 when disabled. */
  percent: number;
  /** The raw stored value, so a caller can log a misconfiguration. */
  configuredPercent: number;
}

/**
 * The single payment policy for marketplace orders (no cash on delivery):
 * FULL transfer is always allowed; DEPOSIT only when the admin switched it on
 * with a positive percent. Read by checkout (OrdersService) and by
 * PaymentOptionsService, so the storefront and the bots can never disagree.
 */
export async function getOrderDepositPolicy(prisma: PrismaService): Promise<OrderDepositPolicy> {
  const settings = await getNumericSettings(prisma, [
    POLICY_KEYS.ORDER_DEPOSIT_ENABLED,
    POLICY_KEYS.ORDER_DEPOSIT_PERCENT,
  ]);
  const configuredPercent = settings[POLICY_KEYS.ORDER_DEPOSIT_PERCENT];
  const enabled = settings[POLICY_KEYS.ORDER_DEPOSIT_ENABLED] === 1 && configuredPercent > 0;
  return {
    enabled,
    percent: enabled ? Math.min(configuredPercent, MAX_ORDER_DEPOSIT_PERCENT) : 0,
    configuredPercent,
  };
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
