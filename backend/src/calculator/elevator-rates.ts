/**
 * The elevator price calculator's rate card: the owner's own price list as a
 * list of line items (machine, cabin, doors, rails, installation labour,
 * supervision…), each either a fixed amount per elevator or an amount per
 * stop, and each priced flat, by quality tier, by capacity, or by both. That
 * prices any number of floors without a "base price up to N stops" table.
 * A monthly maintenance table sits beside it.
 *
 * Stored as one JSON `system_settings` row (`elevator_calculator_rates`),
 * written through the existing PATCH /admin/settings like the platform bank
 * details, and served read-only to the storefront through
 * GET /client/calculator/config. The storefront does the arithmetic
 * (frontend-client/lib/calculator/estimate.ts); this file only decides what a
 * valid card is and whether it is complete enough to publish.
 *
 * Nothing here ships a price: every amount defaults to null, and a card that
 * cannot price any choice is reported as disabled so the page shows
 * "اطلب عرض سعر" instead of a number.
 *
 * Version 1 (base price per tier × capacity for the first N stops + a price
 * per extra stop) is read as an empty version-2 card with its maintenance
 * table and spread carried over, and the old card kept verbatim under
 * `legacyV1` so none of the owner's numbers are lost.
 */

export const ELEVATOR_RATES_KEY = "elevator_calculator_rates";

export const CALCULATOR_TIERS = ["ECONOMY", "STANDARD", "PREMIUM"] as const;
export type CalculatorTier = (typeof CALCULATOR_TIERS)[number];

export const CALCULATOR_CAPACITIES = ["320", "450", "630", "1000"] as const;
export type CalculatorCapacity = (typeof CALCULATOR_CAPACITIES)[number];

export const MAINTENANCE_BANDS = ["upTo5", "from6To10", "from11"] as const;
export type MaintenanceBand = (typeof MAINTENANCE_BANDS)[number];

/** How an item's amount is counted. */
export const ITEM_BASES = ["FIXED", "PER_STOP"] as const;
export type ItemBasis = (typeof ITEM_BASES)[number];

/** When an item is part of the elevator at all. */
export const ITEM_CONDITIONS = [
  "ALWAYS",
  "SEMI_AUTOMATIC_DOORS",
  "AUTOMATIC_DOORS",
  "GEARED",
  "GEARLESS",
] as const;
export type ItemCondition = (typeof ITEM_CONDITIONS)[number];

/** What an item's amount depends on. */
export const ITEM_VARIES = ["NONE", "TIER", "CAPACITY", "TIER_CAPACITY"] as const;
export type ItemVaries = (typeof ITEM_VARIES)[number];

/** A price the admin may leave blank. Blank = "not offered / not priced yet". */
export type Amount = number | null;

export interface PriceItem {
  /** Stable key (lowercase latin, digits, dashes). */
  id: string;
  labelAr: string;
  basis: ItemBasis;
  appliesWhen: ItemCondition;
  varies: ItemVaries;
  /**
   * Keyed by what the item varies on: "ALL" (NONE), a tier, a capacity, or
   * "TIER_CAPACITY" as `${tier}_${capacity}`.
   */
  amounts: Record<string, Amount>;
}

export interface TierRates {
  /** Monthly maintenance contract by number of stops. */
  maintenance: Record<MaintenanceBand, Amount>;
}

export interface ElevatorRateCard {
  version: 2;
  /** Upper end of the shown range = total × (1 + spread/100). */
  spreadPercent: number;
  items: PriceItem[];
  tiers: Record<CalculatorTier, TierRates>;
  /** The version-1 card this one replaced, kept verbatim; never served. */
  legacyV1?: Record<string, unknown>;
}

export const DEFAULT_SPREAD_PERCENT = 10;
export const MAX_ITEMS = 40;
const MAX_AMOUNT = 1_000_000_000;
const MAX_LEGACY_BYTES = 50_000;

/** The keys an item's `amounts` uses for a given `varies`. */
export function amountKeys(varies: ItemVaries): string[] {
  switch (varies) {
    case "NONE":
      return ["ALL"];
    case "TIER":
      return [...CALCULATOR_TIERS];
    case "CAPACITY":
      return [...CALCULATOR_CAPACITIES];
    case "TIER_CAPACITY":
      return CALCULATOR_TIERS.flatMap((t) => CALCULATOR_CAPACITIES.map((c) => `${t}_${c}`));
  }
}

/** The key that prices `item` for one tier × capacity. */
export function amountKey(varies: ItemVaries, tier: CalculatorTier, capacity: CalculatorCapacity): string {
  switch (varies) {
    case "NONE":
      return "ALL";
    case "TIER":
      return tier;
    case "CAPACITY":
      return capacity;
    case "TIER_CAPACITY":
      return `${tier}_${capacity}`;
  }
}

function blankAmounts(varies: ItemVaries): Record<string, Amount> {
  return Object.fromEntries(amountKeys(varies).map((k) => [k, null]));
}

/** The line items a new card starts from: structure only, not a single price. */
export function defaultPriceItems(): PriceItem[] {
  const item = (
    id: string,
    labelAr: string,
    basis: ItemBasis,
    appliesWhen: ItemCondition,
    varies: ItemVaries,
  ): PriceItem => ({ id, labelAr, basis, appliesWhen, varies, amounts: blankAmounts(varies) });
  return [
    item("machine-geared", "ماكينة جير", "FIXED", "GEARED", "TIER_CAPACITY"),
    item("machine-gearless", "ماكينة جيرلس", "FIXED", "GEARLESS", "TIER_CAPACITY"),
    item("cabin", "الكابينة", "FIXED", "ALWAYS", "TIER_CAPACITY"),
    item("controller", "لوحة الكنترول", "FIXED", "ALWAYS", "TIER"),
    item("safety", "أجهزة الأمان (منظم السرعة والباراشوت)", "FIXED", "ALWAYS", "CAPACITY"),
    item("supervision", "الإشراف الهندسي", "FIXED", "ALWAYS", "NONE"),
    item("doors-semi", "أبواب نص أوتوماتيك", "PER_STOP", "SEMI_AUTOMATIC_DOORS", "TIER"),
    item("doors-auto", "أبواب أوتوماتيك", "PER_STOP", "AUTOMATIC_DOORS", "TIER"),
    item("rails", "السكك والحبال والكابلات", "PER_STOP", "ALWAYS", "CAPACITY"),
    item("labor", "مصنعية التركيب", "PER_STOP", "ALWAYS", "NONE"),
  ];
}

function emptyTier(): TierRates {
  return {
    maintenance: Object.fromEntries(MAINTENANCE_BANDS.map((b) => [b, null])) as Record<
      MaintenanceBand,
      Amount
    >,
  };
}

/** The card an admin starts from: the default items, no price anywhere. */
export function emptyElevatorRateCard(): ElevatorRateCard {
  return {
    version: 2,
    spreadPercent: DEFAULT_SPREAD_PERCENT,
    items: defaultPriceItems(),
    tiers: Object.fromEntries(CALCULATOR_TIERS.map((t) => [t, emptyTier()])) as Record<
      CalculatorTier,
      TierRates
    >,
  };
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  Boolean(v) && typeof v === "object" && !Array.isArray(v);

function amount(raw: unknown, where: string): Amount {
  if (raw === null || raw === undefined || raw === "") return null;
  const n = typeof raw === "string" ? Number(raw.trim()) : raw;
  if (typeof n !== "number" || !Number.isFinite(n)) {
    throw new Error(`${where}: لازم يكون رقم`);
  }
  if (n < 0) throw new Error(`${where}: مينفعش يكون بالسالب`);
  if (n > MAX_AMOUNT) throw new Error(`${where}: رقم كبير جدًا`);
  return Math.round(n * 100) / 100;
}

function oneOf<T extends string>(raw: unknown, allowed: readonly T[], where: string): T {
  if (typeof raw === "string" && (allowed as readonly string[]).includes(raw)) return raw as T;
  throw new Error(`${where}: قيمة غير معروفة`);
}

function normalizeItem(raw: unknown, index: number, seen: Set<string>): PriceItem {
  const where = `البند رقم ${index + 1}`;
  if (!isObject(raw)) throw new Error(`${where}: بيانات غير صالحة`);
  const labelAr = typeof raw.labelAr === "string" ? raw.labelAr.trim() : "";
  if (!labelAr) throw new Error(`${where}: اكتب اسم البند`);
  if (labelAr.length > 80) throw new Error(`${where}: الاسم طويل جدًا`);
  const id = typeof raw.id === "string" ? raw.id.trim() : "";
  if (!/^[a-z0-9][a-z0-9-]{0,39}$/.test(id)) throw new Error(`${labelAr}: معرّف البند غير صالح`);
  if (seen.has(id)) throw new Error(`${labelAr}: البند ده متكرر`);
  seen.add(id);
  const basis = oneOf(raw.basis, ITEM_BASES, `${labelAr} — طريقة الحساب`);
  const appliesWhen = oneOf(raw.appliesWhen, ITEM_CONDITIONS, `${labelAr} — بيتحسب إمتى`);
  const varies = oneOf(raw.varies, ITEM_VARIES, `${labelAr} — السعر بيختلف حسب`);
  const src = isObject(raw.amounts) ? raw.amounts : {};
  // Only the keys `varies` uses survive: switching an item from "by tier"
  // to "by capacity" must not leave stale tier prices behind.
  const amounts = Object.fromEntries(
    amountKeys(varies).map((k) => [k, amount(src[k], `${labelAr} (${k})`)]),
  );
  return { id, labelAr, basis, appliesWhen, varies, amounts };
}

function spreadOf(raw: unknown): number {
  if (raw === null || raw === undefined || raw === "") return DEFAULT_SPREAD_PERCENT;
  const n = typeof raw === "string" ? Number(raw.trim()) : raw;
  if (typeof n !== "number" || !Number.isFinite(n) || n < 0 || n > 50) {
    throw new Error("نسبة مدى السعر: لازم تكون من 0 لـ 50");
  }
  return n;
}

function maintenanceInto(card: ElevatorRateCard, tiers: unknown): void {
  const src = isObject(tiers) ? tiers : {};
  for (const tier of CALCULATOR_TIERS) {
    const t = isObject(src[tier]) ? src[tier] : {};
    const m = isObject(t.maintenance) ? t.maintenance : {};
    for (const band of MAINTENANCE_BANDS) {
      card.tiers[tier].maintenance[band] = amount(m[band], `${tier} — الصيانة الشهرية (${band})`);
    }
  }
}

function legacyOf(raw: unknown): Record<string, unknown> | undefined {
  if (!isObject(raw)) return undefined;
  return JSON.stringify(raw).length <= MAX_LEGACY_BYTES ? raw : undefined;
}

/**
 * Build a clean card from untrusted input. Unknown keys are dropped, bad
 * values throw with an Arabic message the settings screen shows as-is.
 */
export function normalizeElevatorRateCard(input: unknown): ElevatorRateCard {
  if (!isObject(input)) throw new Error("جدول أسعار الحاسبة لازم يكون كائن JSON");
  const card = emptyElevatorRateCard();
  card.spreadPercent = spreadOf(input.spreadPercent);
  maintenanceInto(card, input.tiers);

  if (!Array.isArray(input.items)) {
    // A version-1 card: start the items from scratch, keep the old card.
    const legacy = legacyOf(input);
    if (legacy) card.legacyV1 = legacy;
    return card;
  }

  if (input.items.length > MAX_ITEMS) throw new Error(`أقصى عدد بنود ${MAX_ITEMS}`);
  const seen = new Set<string>();
  card.items = input.items.map((raw, i) => normalizeItem(raw, i, seen));
  const legacy = legacyOf(input.legacyV1);
  if (legacy) card.legacyV1 = legacy;
  return card;
}

/** Whether `item` is part of an elevator with these doors and machine. */
function applies(
  item: PriceItem,
  door: "SEMI_AUTOMATIC" | "AUTOMATIC",
  machine: "GEARED" | "GEARLESS",
): boolean {
  switch (item.appliesWhen) {
    case "ALWAYS":
      return true;
    case "SEMI_AUTOMATIC_DOORS":
      return door === "SEMI_AUTOMATIC";
    case "AUTOMATIC_DOORS":
      return door === "AUTOMATIC";
    case "GEARED":
      return machine === "GEARED";
    case "GEARLESS":
      return machine === "GEARLESS";
  }
}

const DOOR_CONDITIONS: Record<"SEMI_AUTOMATIC" | "AUTOMATIC", ItemCondition> = {
  SEMI_AUTOMATIC: "SEMI_AUTOMATIC_DOORS",
  AUTOMATIC: "AUTOMATIC_DOORS",
};

/**
 * The door and machine choices the items describe. Once any item depends on
 * the door type, a door type no item covers is not offered (otherwise an
 * elevator "with automatic doors" would be priced with no doors at all);
 * the same for the machine. With no such item at all, the choice does not
 * change the price and both options stay open.
 */
export function offeredOptions(items: PriceItem[]): {
  doors: ("SEMI_AUTOMATIC" | "AUTOMATIC")[];
  machines: ("GEARED" | "GEARLESS")[];
} {
  const has = (c: ItemCondition) => items.some((i) => i.appliesWhen === c);
  const allDoors = ["SEMI_AUTOMATIC", "AUTOMATIC"] as const;
  const allMachines = ["GEARED", "GEARLESS"] as const;
  const doorAware = allDoors.some((d) => has(DOOR_CONDITIONS[d]));
  const machineAware = allMachines.some((m) => has(m));
  return {
    doors: doorAware ? allDoors.filter((d) => has(DOOR_CONDITIONS[d])) : [...allDoors],
    machines: machineAware ? allMachines.filter((m) => has(m)) : [...allMachines],
  };
}

/**
 * Whether the card prices this tier × capacity for at least one choice of
 * doors and machine: every item that choice includes has an amount, and the
 * total is above zero.
 */
export function isCellPriced(
  card: ElevatorRateCard,
  tier: CalculatorTier,
  capacity: CalculatorCapacity,
): boolean {
  const { doors, machines } = offeredOptions(card.items);
  return doors.some((door) =>
    machines.some((machine) => {
      const included = card.items.filter((i) => applies(i, door, machine));
      if (included.length === 0) return false;
      let total = 0;
      for (const item of included) {
        const v = item.amounts[amountKey(item.varies, tier, capacity)];
        if (v === null || v === undefined) return false;
        total += v;
      }
      return total > 0;
    }),
  );
}

export interface RateCardStatus {
  /** At least one tier × capacity can be priced from the items. */
  elevatorEnabled: boolean;
  /** At least one maintenance price is filled. */
  maintenanceEnabled: boolean;
}

export function rateCardStatus(card: ElevatorRateCard): RateCardStatus {
  const anyCell = CALCULATOR_TIERS.some((t) =>
    CALCULATOR_CAPACITIES.some((c) => isCellPriced(card, t, c)),
  );
  const anyMaintenance = CALCULATOR_TIERS.some((t) =>
    MAINTENANCE_BANDS.some((b) => {
      const v = card.tiers[t].maintenance[b];
      return v !== null && v > 0;
    }),
  );
  return { elevatorEnabled: anyCell, maintenanceEnabled: anyMaintenance };
}

/**
 * Validate an admin's `elevator_calculator_rates` value before it is stored.
 * Returns the JSON string to persist ("" clears the setting). Throws a plain
 * Error with an Arabic message.
 */
export function validateElevatorRatesValue(value: string): string {
  const trimmed = (value ?? "").trim();
  if (trimmed === "" || trimmed === "{}" || trimmed === "null") return "";
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw new Error("جدول أسعار الحاسبة لازم يتبعت كـ JSON صالح");
  }
  return JSON.stringify(normalizeElevatorRateCard(parsed));
}

/** Lenient read of a stored value: anything unreadable counts as "no card". */
export function parseStoredElevatorRates(raw: string | null | undefined): ElevatorRateCard | null {
  if (!raw || !raw.trim()) return null;
  try {
    return normalizeElevatorRateCard(JSON.parse(raw));
  } catch {
    return null;
  }
}

export type PublicCalculatorConfig =
  | { enabled: false }
  | ({ enabled: true; rates: Omit<ElevatorRateCard, "legacyV1"> } & RateCardStatus);

/** What GET /client/calculator/config returns for a stored value. */
export function publicCalculatorConfig(raw: string | null | undefined): PublicCalculatorConfig {
  const card = parseStoredElevatorRates(raw);
  if (!card) return { enabled: false };
  const status = rateCardStatus(card);
  if (!status.elevatorEnabled && !status.maintenanceEnabled) return { enabled: false };
  // The old card stays in the database for the owner, not on the storefront.
  const { legacyV1: _legacy, ...rates } = card;
  return { enabled: true, ...status, rates };
}
