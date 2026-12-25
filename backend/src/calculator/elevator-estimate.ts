/**
 * The price calculator's arithmetic, run on the server so the storefront
 * never receives the rate card: the visitor's choices come in, only the
 * rounded total range goes out (GET /client/calculator/estimate). Item
 * prices, factors and the per-item breakdown stay internal.
 *
 * A missing amount makes the whole estimate null, so the page falls back to
 * "اطلب عرض سعر" instead of showing a partial (too-low) number.
 */
import {
  CALCULATOR_CAPACITIES,
  CALCULATOR_TIERS,
  itemAmount,
  parseStoredElevatorRates,
  rateCardStatus,
  offeredOptions,
  type CalculatorCapacity,
  type CalculatorTier,
  type ElevatorRateCard,
  type ItemCondition,
  type MaintenanceBand,
  type PriceItem,
  type RateCardStatus,
} from "./elevator-rates";

export const BUILDING_TYPES = ["RESIDENTIAL", "VILLA", "COMMERCIAL", "HOSPITAL"] as const;
export type BuildingType = (typeof BUILDING_TYPES)[number];

export const DOOR_TYPES = ["SEMI_AUTOMATIC", "AUTOMATIC"] as const;
export type DoorType = (typeof DOOR_TYPES)[number];

export const MACHINE_TYPES = ["GEARED", "GEARLESS"] as const;
export type MachineType = (typeof MACHINE_TYPES)[number];

export const MAX_FLOORS = 40;
/** A building needs at least two floors above ground to be worth a lift… */
export const MIN_FLOORS = 2;
/** …but a villa lift from the ground to the first floor is common. */
export const MIN_FLOORS_VILLA = 1;

/** Floors above ground, clamped to what the calculator prices. */
export function clampFloors(floors: number, buildingType: BuildingType): number {
  const min = buildingType === "VILLA" ? MIN_FLOORS_VILLA : MIN_FLOORS;
  if (!Number.isFinite(floors)) return min;
  return Math.min(MAX_FLOORS, Math.max(min, Math.round(floors)));
}

/** Stops = the ground floor + every floor above it. */
export function stopsForFloors(floors: number, buildingType: BuildingType): number {
  return clampFloors(floors, buildingType) + 1;
}

export function maintenanceBand(stops: number): MaintenanceBand {
  if (stops <= 5) return "upTo5";
  if (stops <= 10) return "from6To10";
  return "from11";
}

/** Round the range outward to a step that reads as an estimate, not a quote. */
function roundRange(low: number, high: number): { low: number; high: number } {
  const step = low >= 10_000 ? 1000 : low >= 1000 ? 50 : 1;
  // Epsilon: 1500 × 1.1 is 1650.0000000000002 in floating point.
  return { low: Math.floor(low / step + 1e-9) * step, high: Math.ceil(high / step - 1e-9) * step };
}

const spread = (card: ElevatorRateCard) => 1 + card.spreadPercent / 100;

const DOOR_CONDITION: Record<DoorType, ItemCondition> = {
  SEMI_AUTOMATIC: "SEMI_AUTOMATIC_DOORS",
  AUTOMATIC: "AUTOMATIC_DOORS",
};

function applies(item: PriceItem, door: DoorType, machine: MachineType): boolean {
  switch (item.appliesWhen) {
    case "ALWAYS":
      return true;
    case "SEMI_AUTOMATIC_DOORS":
    case "AUTOMATIC_DOORS":
      return item.appliesWhen === DOOR_CONDITION[door];
    case "GEARED":
    case "GEARLESS":
      return item.appliesWhen === machine;
  }
}

export interface ElevatorEstimateInput {
  buildingType: BuildingType;
  /** Floors above ground. */
  floors: number;
  capacity: CalculatorCapacity;
  tier: CalculatorTier;
  doorType: DoorType;
  machineType: MachineType;
}

/** Fixed items once, per-stop items × stops; null for any missing amount. */
function elevatorTotal(input: ElevatorEstimateInput, card: ElevatorRateCard, stops: number): number | null {
  const offered = offeredOptions(card.items);
  if (!offered.doors.includes(input.doorType) || !offered.machines.includes(input.machineType)) return null;
  let total = 0;
  let included = 0;
  for (const item of card.items) {
    if (!applies(item, input.doorType, input.machineType)) continue;
    const unit = itemAmount(card, item, input.tier, input.capacity);
    if (unit === null) return null;
    total += item.basis === "PER_STOP" ? unit * stops : unit;
    included++;
  }
  return included > 0 && total > 0 ? total : null;
}

export interface ElevatorEstimate {
  stops: number;
  /** Displayed range, rounded outward. */
  low: number;
  high: number;
}

export function computeElevatorEstimate(
  input: ElevatorEstimateInput,
  card: ElevatorRateCard | null,
): ElevatorEstimate | null {
  if (!card) return null;
  const stops = stopsForFloors(input.floors, input.buildingType);
  const total = elevatorTotal(input, card, stops);
  if (total === null) return null;
  return { stops, ...roundRange(total, total * spread(card)) };
}

export interface MaintenanceEstimateInput {
  buildingType: BuildingType;
  floors: number;
  tier: CalculatorTier;
}

export interface MaintenanceEstimate {
  stops: number;
  band: MaintenanceBand;
  low: number;
  high: number;
}

export function computeMaintenanceEstimate(
  input: MaintenanceEstimateInput,
  card: ElevatorRateCard | null,
): MaintenanceEstimate | null {
  if (!card) return null;
  const stops = stopsForFloors(input.floors, input.buildingType);
  const band = maintenanceBand(stops);
  const monthly = card.tiers[input.tier]?.maintenance[band];
  if (monthly == null || monthly <= 0) return null;
  return { stops, band, ...roundRange(monthly, monthly * spread(card)) };
}

export interface PricedOptions {
  doors: DoorType[];
  machines: MachineType[];
}

/** The door/machine choices priced for one tier × capacity (empty = cell not priced). */
export function pricedOptions(
  card: ElevatorRateCard,
  tier: CalculatorTier,
  capacity: CalculatorCapacity,
): PricedOptions {
  const { doors, machines } = offeredOptions(card.items);
  const priced = (doorType: DoorType, machineType: MachineType) =>
    elevatorTotal(
      { buildingType: "RESIDENTIAL", floors: MIN_FLOORS, capacity, tier, doorType, machineType },
      card,
      MIN_FLOORS + 1,
    ) !== null;
  return {
    doors: doors.filter((d) => machines.some((m) => priced(d, m))),
    machines: machines.filter((m) => doors.some((d) => priced(d, m))),
  };
}

export type CalculatorOptions = Record<CalculatorTier, Record<CalculatorCapacity, PricedOptions>>;

/**
 * Which choices the storefront may offer — which tier × capacity cells are
 * priced and with which doors/machines. Says what is available, never what
 * anything costs.
 */
export function calculatorOptions(card: ElevatorRateCard): CalculatorOptions {
  return Object.fromEntries(
    CALCULATOR_TIERS.map((t) => [
      t,
      Object.fromEntries(CALCULATOR_CAPACITIES.map((c) => [c, pricedOptions(card, t, c)])),
    ]),
  ) as CalculatorOptions;
}

export type EstimateQuery =
  | ({ mode: "installation" } & ElevatorEstimateInput)
  | ({ mode: "maintenance" } & MaintenanceEstimateInput);

function oneOf<T extends string>(raw: unknown, allowed: readonly T[], name: string): T {
  if (typeof raw === "string" && (allowed as readonly string[]).includes(raw)) return raw as T;
  throw new Error(`${name}: invalid value`);
}

/** Parse GET /client/calculator/estimate's query string; throws on a bad value. */
export function parseEstimateQuery(q: Record<string, unknown>): EstimateQuery {
  const buildingType = oneOf(q.buildingType, BUILDING_TYPES, "buildingType");
  const floors = Number(q.floors);
  if (typeof q.floors !== "string" || !Number.isFinite(floors)) throw new Error("floors: invalid value");
  const tier = oneOf(q.tier, CALCULATOR_TIERS, "tier");
  if (q.mode === "maintenance") return { mode: "maintenance", buildingType, floors, tier };
  oneOf(q.mode, ["installation"] as const, "mode");
  return {
    mode: "installation",
    buildingType,
    floors,
    tier,
    capacity: oneOf(q.capacity, CALCULATOR_CAPACITIES, "capacity"),
    doorType: oneOf(q.doorType, DOOR_TYPES, "doorType"),
    machineType: oneOf(q.machineType, MACHINE_TYPES, "machineType"),
  };
}

export type PublicEstimate =
  | { priced: false }
  | ({ priced: true } & ElevatorEstimate)
  | ({ priced: true } & MaintenanceEstimate);

/** What GET /client/calculator/estimate returns: the total range, nothing else. */
export function publicEstimate(query: EstimateQuery, card: ElevatorRateCard | null): PublicEstimate {
  const e =
    query.mode === "maintenance" ? computeMaintenanceEstimate(query, card) : computeElevatorEstimate(query, card);
  return e ? { priced: true, ...e } : { priced: false };
}

export type PublicCalculatorConfig =
  | { enabled: false }
  | ({ enabled: true; options: CalculatorOptions } & RateCardStatus);

/**
 * What GET /client/calculator/config returns for a stored value: whether the
 * calculator is on and which choices it can price. No amount, factor or item
 * leaves the server — prices come from the estimate endpoint as totals only.
 */
export function publicCalculatorConfig(raw: string | null | undefined): PublicCalculatorConfig {
  const card = parseStoredElevatorRates(raw);
  if (!card) return { enabled: false };
  const status = rateCardStatus(card);
  if (!status.elevatorEnabled && !status.maintenanceEnabled) return { enabled: false };
  return { enabled: true, ...status, options: calculatorOptions(card) };
}

/** Longest list of floor counts one price table may ask for. */
export const MAX_TABLE_FLOORS = 12;

export interface PriceTableQuery {
  buildingType: BuildingType;
  floors: number[];
}

/** Parse GET /client/calculator/table's query string; throws on a bad value. */
export function parsePriceTableQuery(q: Record<string, unknown>): PriceTableQuery {
  const buildingType = oneOf(q.buildingType, BUILDING_TYPES, "buildingType");
  if (typeof q.floors !== "string") throw new Error("floors: invalid value");
  const floors = q.floors.split(",").map((f) => (/^\d{1,2}$/.test(f.trim()) ? Number(f) : Number.NaN));
  if (floors.length > MAX_TABLE_FLOORS || floors.some((f) => !Number.isInteger(f) || clampFloors(f, buildingType) !== f)) {
    throw new Error("floors: invalid value");
  }
  return { buildingType, floors: [...new Set(floors)].sort((a, b) => a - b) };
}

export interface PriceTableRow extends ElevatorEstimate {
  floors: number;
  tier: CalculatorTier;
  capacity: CalculatorCapacity;
  doorType: DoorType;
  machineType: MachineType;
}

export type PublicPriceTable = { enabled: false } | { enabled: true; updatedAt: string | null; rows: PriceTableRow[] };

/**
 * What GET /client/calculator/table returns: the same total ranges the
 * estimate endpoint gives, for every priced tier × capacity at the asked
 * floor counts, so a page can print a price table in its HTML. Each cell uses
 * the first priced door and machine (the calculator's own defaults), and the
 * row says which. A cell the card cannot price is left out, never guessed.
 */
export function publicPriceTable(
  query: PriceTableQuery,
  card: ElevatorRateCard | null,
  updatedAt: Date | null = null,
): PublicPriceTable {
  if (!card || !rateCardStatus(card).elevatorEnabled) return { enabled: false };
  const rows: PriceTableRow[] = [];
  for (const tier of CALCULATOR_TIERS) {
    for (const capacity of CALCULATOR_CAPACITIES) {
      const { doors, machines } = pricedOptions(card, tier, capacity);
      if (!doors.length || !machines.length) continue;
      for (const floors of query.floors) {
        const choice = { buildingType: query.buildingType, floors, tier, capacity, doorType: doors[0], machineType: machines[0] };
        const e = computeElevatorEstimate(choice, card);
        if (e) rows.push({ floors, tier, capacity, doorType: doors[0], machineType: machines[0], ...e });
      }
    }
  }
  return rows.length ? { enabled: true, updatedAt: updatedAt?.toISOString() ?? null, rows } : { enabled: false };
}
