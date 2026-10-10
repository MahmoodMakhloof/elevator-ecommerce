/**
 * The elevator price calculator's rate card, built to be quick to fill and
 * tune: a list of line items (machine, cabin, doors, rails, installation
 * labour, supervision…), each with ONE price, either per elevator or per
 * stop, plus two small factor tables — one per quality tier, one per
 * capacity. An item marked "by tier" / "by capacity" is multiplied by that
 * factor:
 *
 *   item = price × (tier factor if byTier) × (capacity factor if byCapacity)
 *   total = Σ fixed items + Σ per-stop items × stops
 *
 * so about seventeen numbers price every tier, capacity and number of
 * floors. A monthly maintenance table sits beside it.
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

/** A price the admin may leave blank. Blank = "not offered / not priced yet". */
export type Amount = number | null;

export interface PriceItem {
  /** Stable key (lowercase latin, digits, dashes). */
  id: string;
  labelAr: string;
  basis: ItemBasis;
  appliesWhen: ItemCondition;
  /** One price: per elevator (FIXED) or per stop (PER_STOP). */
  price: Amount;
  /** Multiply by the tier factor. */
  byTier: boolean;
  /** Multiply by the capacity factor. */
  byCapacity: boolean;
}

export interface TierRates {
  /** Monthly maintenance contract by number of stops. */
  maintenance: Record<MaintenanceBand, Amount>;
}

export interface ElevatorRateCard {
  version: 2;
  /** Upper end of the shown range = total × (1 + spread/100). */
  spreadPercent: number;
  /** Blank = that tier is not offered. */
  tierFactors: Record<CalculatorTier, Amount>;
  /** Blank = that capacity is not offered. */
  capacityFactors: Record<CalculatorCapacity, Amount>;
  items: PriceItem[];
  tiers: Record<CalculatorTier, TierRates>;
  /** The version-1 card this one replaced, kept verbatim; never served. */
  legacyV1?: Record<string, unknown>;
}

export const DEFAULT_SPREAD_PERCENT = 10;
export const MAX_ITEMS = 40;
const MAX_AMOUNT = 1_000_000_000;
const MAX_LEGACY_BYTES = 50_000;

const MAX_FACTOR = 20;

/**
 * The amount `item` adds for one tier × capacity before the per-stop
 * multiplication, or null when its price or a factor it needs is blank.
 */
export function itemAmount(
  card: Pick<ElevatorRateCard, "tierFactors" | "capacityFactors">,
  item: PriceItem,
  tier: CalculatorTier,
  capacity: CalculatorCapacity,
): Amount {
  if (item.price === null) return null;
  let v = item.price;
  if (item.byTier) {
    const f = card.tierFactors[tier];
    if (f === null || f === undefined) return null;
    v *= f;
  }
  if (item.byCapacity) {
    const f = card.capacityFactors[capacity];
    if (f === null || f === undefined) return null;
    v *= f;
  }
  return Math.round(v * 100) / 100;
}

/** The line items a new card starts from: structure only, not a single price. */
export function defaultPriceItems(): PriceItem[] {
  const item = (
    id: string,
    labelAr: string,
    basis: ItemBasis,
    appliesWhen: ItemCondition,
    byTier: boolean,
    byCapacity: boolean,
  ): PriceItem => ({ id, labelAr, basis, appliesWhen, price: null, byTier, byCapacity });
  return [
    item("machine-geared", "ماكينة جير", "FIXED", "GEARED", true, true),
    item("machine-gearless", "ماكينة جيرلس", "FIXED", "GEARLESS", true, true),
    item("cabin", "الكابينة", "FIXED", "ALWAYS", true, true),
    item("controller", "لوحة الكنترول", "FIXED", "ALWAYS", true, false),
    item("safety", "أجهزة الأمان (منظم السرعة والباراشوت)", "FIXED", "ALWAYS", false, true),
    item("supervision", "الإشراف الهندسي", "FIXED", "ALWAYS", false, false),
    item("doors-semi", "أبواب نص أوتوماتيك", "PER_STOP", "SEMI_AUTOMATIC_DOORS", true, false),
    item("doors-auto", "أبواب أوتوماتيك", "PER_STOP", "AUTOMATIC_DOORS", true, false),
    item("rails", "السكك والحبال والكابلات", "PER_STOP", "ALWAYS", false, true),
    item("labor", "مصنعية التركيب", "PER_STOP", "ALWAYS", false, false),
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

/** The card an admin starts from: the default items, no price or factor anywhere. */
export function emptyElevatorRateCard(): ElevatorRateCard {
  return {
    version: 2,
    spreadPercent: DEFAULT_SPREAD_PERCENT,
    tierFactors: Object.fromEntries(CALCULATOR_TIERS.map((t) => [t, null])) as Record<CalculatorTier, Amount>,
    capacityFactors: Object.fromEntries(CALCULATOR_CAPACITIES.map((c) => [c, null])) as Record<
      CalculatorCapacity,
      Amount
    >,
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
  return {
    id,
    labelAr,
    basis,
    appliesWhen,
    price: amount(raw.price, `${labelAr} — السعر`),
    byTier: raw.byTier === true,
    byCapacity: raw.byCapacity === true,
  };
}

function factor(raw: unknown, where: string): Amount {
  if (raw === null || raw === undefined || raw === "") return null;
  const n = typeof raw === "string" ? Number(raw.trim()) : raw;
  if (typeof n !== "number" || !Number.isFinite(n) || n <= 0 || n > MAX_FACTOR) {
    throw new Error(`${where}: لازم يكون رقم أكبر من 0 ولحد ${MAX_FACTOR}`);
  }
  return Math.round(n * 1000) / 1000;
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
  const tf = isObject(input.tierFactors) ? input.tierFactors : {};
  for (const t of CALCULATOR_TIERS) card.tierFactors[t] = factor(tf[t], `معامل الفئة (${t})`);
  const cf = isObject(input.capacityFactors) ? input.capacityFactors : {};
  for (const c of CALCULATOR_CAPACITIES) card.capacityFactors[c] = factor(cf[c], `معامل الحمولة (${c} كجم)`);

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
        const v = itemAmount(card, item, tier, capacity);
        if (v === null) return false;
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
