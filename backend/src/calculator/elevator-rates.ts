/**
 * The elevator price calculator's rate card: the owner's own price list for a
 * complete new elevator (by quality tier × capacity), the per-stop and option
 * surcharges, installation, and a monthly maintenance table.
 *
 * Stored as one JSON `system_settings` row (`elevator_calculator_rates`),
 * written through the existing PATCH /admin/settings like the platform bank
 * details, and served read-only to the storefront through
 * GET /client/calculator/config. The storefront does the arithmetic
 * (frontend-client/lib/calculator/estimate.ts); this file only decides what a
 * valid card is and whether it is complete enough to publish.
 *
 * Nothing here ships a price: every amount defaults to null, and a card with
 * no usable cell is reported as disabled so the page shows "اطلب عرض سعر"
 * instead of a number.
 */

export const ELEVATOR_RATES_KEY = "elevator_calculator_rates";

export const CALCULATOR_TIERS = ["ECONOMY", "STANDARD", "PREMIUM"] as const;
export type CalculatorTier = (typeof CALCULATOR_TIERS)[number];

export const CALCULATOR_CAPACITIES = ["320", "450", "630", "1000"] as const;
export type CalculatorCapacity = (typeof CALCULATOR_CAPACITIES)[number];

export const MAINTENANCE_BANDS = ["upTo5", "from6To10", "from11"] as const;
export type MaintenanceBand = (typeof MAINTENANCE_BANDS)[number];

/** A price the admin may leave blank. Blank = "not offered / not priced yet". */
export type Amount = number | null;

export interface CapacityRate {
  /** Complete elevator (equipment) for `baseStops` stops. */
  base: Amount;
  /** Each stop beyond `baseStops`. */
  perExtraStop: Amount;
}

export interface TierRates {
  capacities: Record<CalculatorCapacity, CapacityRate>;
  /** Automatic (vs semi-automatic) landing doors, per stop. */
  automaticDoorPerStop: Amount;
  /** Gearless machine instead of geared, flat. */
  gearlessFlat: Amount;
  /** Monthly maintenance contract by number of stops. */
  maintenance: Record<MaintenanceBand, Amount>;
}

export interface ElevatorRateCard {
  /** Stops the base price covers (ground included). */
  baseStops: number;
  /** Upper end of the shown range = total × (1 + spread/100). */
  spreadPercent: number;
  installation: { fixed: Amount; perStop: Amount };
  tiers: Record<CalculatorTier, TierRates>;
}

export const DEFAULT_BASE_STOPS = 4;
export const DEFAULT_SPREAD_PERCENT = 10;
const MAX_AMOUNT = 1_000_000_000;

function emptyTier(): TierRates {
  return {
    capacities: Object.fromEntries(
      CALCULATOR_CAPACITIES.map((c) => [c, { base: null, perExtraStop: null }]),
    ) as Record<CalculatorCapacity, CapacityRate>,
    automaticDoorPerStop: null,
    gearlessFlat: null,
    maintenance: Object.fromEntries(MAINTENANCE_BANDS.map((b) => [b, null])) as Record<
      MaintenanceBand,
      Amount
    >,
  };
}

/** The card an admin starts from: structure only, not a single price. */
export function emptyElevatorRateCard(): ElevatorRateCard {
  return {
    baseStops: DEFAULT_BASE_STOPS,
    spreadPercent: DEFAULT_SPREAD_PERCENT,
    installation: { fixed: null, perStop: null },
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

function integerIn(raw: unknown, fallback: number, min: number, max: number, where: string): number {
  if (raw === null || raw === undefined || raw === "") return fallback;
  const n = typeof raw === "string" ? Number(raw.trim()) : raw;
  if (typeof n !== "number" || !Number.isInteger(n) || n < min || n > max) {
    throw new Error(`${where}: لازم يكون رقم صحيح من ${min} لـ ${max}`);
  }
  return n;
}

/**
 * Build a clean card from untrusted input. Unknown keys are dropped, bad
 * values throw with an Arabic message the settings screen shows as-is.
 */
export function normalizeElevatorRateCard(input: unknown): ElevatorRateCard {
  if (!isObject(input)) throw new Error("جدول أسعار الحاسبة لازم يكون كائن JSON");
  const card = emptyElevatorRateCard();

  card.baseStops = integerIn(input.baseStops, DEFAULT_BASE_STOPS, 2, 40, "عدد الوقفات المشمولة في السعر الأساسي");
  const spread = input.spreadPercent;
  if (spread !== null && spread !== undefined && spread !== "") {
    const n = typeof spread === "string" ? Number(spread.trim()) : spread;
    if (typeof n !== "number" || !Number.isFinite(n) || n < 0 || n > 50) {
      throw new Error("نسبة مدى السعر: لازم تكون من 0 لـ 50");
    }
    card.spreadPercent = n;
  }

  const inst = isObject(input.installation) ? input.installation : {};
  card.installation = {
    fixed: amount(inst.fixed, "التركيب — مبلغ ثابت"),
    perStop: amount(inst.perStop, "التركيب — لكل وقفة"),
  };

  const tiers = isObject(input.tiers) ? input.tiers : {};
  for (const tier of CALCULATOR_TIERS) {
    const src = isObject(tiers[tier]) ? tiers[tier] : {};
    const caps = isObject(src.capacities) ? src.capacities : {};
    const out = card.tiers[tier];
    for (const cap of CALCULATOR_CAPACITIES) {
      const cell = isObject(caps[cap]) ? caps[cap] : {};
      out.capacities[cap] = {
        base: amount(cell.base, `${tier} ${cap} كجم — السعر الأساسي`),
        perExtraStop: amount(cell.perExtraStop, `${tier} ${cap} كجم — الوقفة الإضافية`),
      };
    }
    out.automaticDoorPerStop = amount(src.automaticDoorPerStop, `${tier} — فرق الباب الأوتوماتيك`);
    out.gearlessFlat = amount(src.gearlessFlat, `${tier} — فرق الماكينة الجيرلس`);
    const m = isObject(src.maintenance) ? src.maintenance : {};
    for (const band of MAINTENANCE_BANDS) {
      out.maintenance[band] = amount(m[band], `${tier} — الصيانة الشهرية (${band})`);
    }
  }
  return card;
}

/** A tier × capacity cell the calculator can price. */
export function isCellPriced(cell: CapacityRate | undefined): boolean {
  return Boolean(cell && cell.base !== null && cell.base > 0 && cell.perExtraStop !== null);
}

export interface RateCardStatus {
  /** At least one tier × capacity cell plus installation is filled. */
  elevatorEnabled: boolean;
  /** At least one maintenance price is filled. */
  maintenanceEnabled: boolean;
}

export function rateCardStatus(card: ElevatorRateCard): RateCardStatus {
  const installation = card.installation.fixed !== null && card.installation.perStop !== null;
  const anyCell = CALCULATOR_TIERS.some((t) =>
    CALCULATOR_CAPACITIES.some((c) => isCellPriced(card.tiers[t].capacities[c])),
  );
  const anyMaintenance = CALCULATOR_TIERS.some((t) =>
    MAINTENANCE_BANDS.some((b) => {
      const v = card.tiers[t].maintenance[b];
      return v !== null && v > 0;
    }),
  );
  return { elevatorEnabled: installation && anyCell, maintenanceEnabled: anyMaintenance };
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
  | ({ enabled: true; rates: ElevatorRateCard } & RateCardStatus);

/** What GET /client/calculator/config returns for a stored value. */
export function publicCalculatorConfig(raw: string | null | undefined): PublicCalculatorConfig {
  const card = parseStoredElevatorRates(raw);
  if (!card) return { enabled: false };
  const status = rateCardStatus(card);
  if (!status.elevatorEnabled && !status.maintenanceEnabled) return { enabled: false };
  return { enabled: true, ...status, rates: card };
}
