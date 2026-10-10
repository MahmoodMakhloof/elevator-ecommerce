/**
 * Elevator price calculator arithmetic — pure, shared by the calculator page,
 * the scenario pages and their tests.
 *
 * Every amount comes from the admin's rate card (a list of fixed and
 * per-stop line items); this module only adds them up for any number of
 * floors. A missing cell makes the whole estimate null, so the page falls back to
 * "اطلب عرض سعر" instead of showing a partial (too-low) number.
 */
import type {
  CalculatorBuildingType,
  Capacity,
  DoorType,
  ElevatorRateCard,
  ItemCondition,
  MachineType,
  MaintenanceBand,
  PriceItem,
  Tier,
} from "./types";
import { CAPACITIES, TIERS } from "./types";

export const MAX_FLOORS = 40;
/** A building needs at least two floors above ground to be worth a lift… */
export const MIN_FLOORS = 2;
/** …but a villa lift from the ground to the first floor is common. */
export const MIN_FLOORS_VILLA = 1;

export function minFloors(buildingType: CalculatorBuildingType): number {
  return buildingType === "VILLA" ? MIN_FLOORS_VILLA : MIN_FLOORS;
}

/** Floors above ground, clamped to what the calculator prices. */
export function clampFloors(floors: number, buildingType: CalculatorBuildingType): number {
  const min = minFloors(buildingType);
  if (!Number.isFinite(floors)) return min;
  return Math.min(MAX_FLOORS, Math.max(min, Math.round(floors)));
}

/** Stops = the ground floor + every floor above it. */
export function stopsForFloors(floors: number, buildingType: CalculatorBuildingType): number {
  return clampFloors(floors, buildingType) + 1;
}

export interface ElevatorEstimateInput {
  buildingType: CalculatorBuildingType;
  /** Floors above ground. */
  floors: number;
  capacity: Capacity;
  tier: Tier;
  doorType: DoorType;
  machineType: MachineType;
}

export interface EstimateLine {
  /** The rate-card item id. */
  key: string;
  labelAr: string;
  amount: number;
}

export interface ElevatorEstimate {
  stops: number;
  lines: EstimateLine[];
  total: number;
  /** Displayed range, rounded outward. */
  low: number;
  high: number;
}

/** Round the range outward to a step that reads as an estimate, not a quote. */
function roundRange(low: number, high: number): { low: number; high: number } {
  const step = low >= 10_000 ? 1000 : low >= 1000 ? 50 : 1;
  // Epsilon: 1500 × 1.1 is 1650.0000000000002 in floating point.
  return { low: Math.floor(low / step + 1e-9) * step, high: Math.ceil(high / step - 1e-9) * step };
}

function spreadOf(rates: ElevatorRateCard): number {
  const s = rates.spreadPercent;
  return Number.isFinite(s) && s >= 0 ? s : 10;
}

/**
 * What `item` adds for one tier × capacity before the per-stop
 * multiplication: price × tier factor (if byTier) × capacity factor (if
 * byCapacity). Null when the price or a factor it needs is blank.
 */
export function itemAmount(
  rates: Pick<ElevatorRateCard, "tierFactors" | "capacityFactors">,
  item: PriceItem,
  tier: Tier,
  capacity: Capacity,
): number | null {
  if (item.price == null || !Number.isFinite(item.price) || item.price < 0) return null;
  let v = item.price;
  if (item.byTier) {
    const f = rates.tierFactors?.[tier];
    if (f == null || !(f > 0)) return null;
    v *= f;
  }
  if (item.byCapacity) {
    const f = rates.capacityFactors?.[`${capacity}`];
    if (f == null || !(f > 0)) return null;
    v *= f;
  }
  return Math.round(v * 100) / 100;
}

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

/**
 * The door and machine choices the items describe (mirrors the backend).
 * Once any item depends on the door type, a door type no item covers is not
 * offered — otherwise "automatic doors" would be priced with no doors at
 * all; the same for the machine. With no such item, both stay open.
 */
export function offeredOptions(items: PriceItem[]): { doors: DoorType[]; machines: MachineType[] } {
  const has = (c: ItemCondition) => items.some((i) => i.appliesWhen === c);
  const allDoors: DoorType[] = ["SEMI_AUTOMATIC", "AUTOMATIC"];
  const allMachines: MachineType[] = ["GEARED", "GEARLESS"];
  const doorAware = allDoors.some((d) => has(DOOR_CONDITION[d]));
  const machineAware = allMachines.some((m) => has(m));
  return {
    doors: doorAware ? allDoors.filter((d) => has(DOOR_CONDITION[d])) : allDoors,
    machines: machineAware ? allMachines.filter((m) => has(m)) : allMachines,
  };
}

/**
 * Fixed items once, per-stop items × the number of stops. Any included item
 * without an amount makes the whole estimate null, so the page asks for a
 * quote instead of showing a partial (too-low) number.
 */
export function computeElevatorEstimate(
  input: ElevatorEstimateInput,
  rates: ElevatorRateCard | null | undefined,
): ElevatorEstimate | null {
  if (!rates || !Array.isArray(rates.items)) return null;
  const offered = offeredOptions(rates.items);
  if (!offered.doors.includes(input.doorType) || !offered.machines.includes(input.machineType)) return null;

  const stops = stopsForFloors(input.floors, input.buildingType);
  const lines: EstimateLine[] = [];
  for (const item of rates.items) {
    if (!applies(item, input.doorType, input.machineType)) continue;
    const unit = itemAmount(rates, item, input.tier, input.capacity);
    if (unit == null) return null;
    const perStop = item.basis === "PER_STOP";
    lines.push({
      key: item.id,
      labelAr: perStop ? `${item.labelAr} (${stops} وقفات)` : item.labelAr,
      amount: perStop ? unit * stops : unit,
    });
  }

  const total = lines.reduce((n, l) => n + l.amount, 0);
  if (lines.length === 0 || total <= 0) return null;
  return { stops, lines, total, ...roundRange(total, total * (1 + spreadOf(rates) / 100)) };
}

export function maintenanceBand(stops: number): MaintenanceBand {
  if (stops <= 5) return "upTo5";
  if (stops <= 10) return "from6To10";
  return "from11";
}

export const MAINTENANCE_BAND_LABELS: Record<MaintenanceBand, string> = {
  upTo5: "حتى 5 وقفات",
  from6To10: "من 6 لـ 10 وقفات",
  from11: "11 وقفة وأكتر",
};

export interface MaintenanceEstimateInput {
  buildingType: CalculatorBuildingType;
  floors: number;
  tier: Tier;
}

export interface MaintenanceEstimate {
  stops: number;
  band: MaintenanceBand;
  monthly: number;
  low: number;
  high: number;
}

export function computeMaintenanceEstimate(
  input: MaintenanceEstimateInput,
  rates: ElevatorRateCard | null | undefined,
): MaintenanceEstimate | null {
  if (!rates) return null;
  const stops = stopsForFloors(input.floors, input.buildingType);
  const band = maintenanceBand(stops);
  const monthly = rates.tiers?.[input.tier]?.maintenance?.[band];
  if (monthly == null || monthly <= 0) return null;
  return { stops, band, monthly, ...roundRange(monthly, monthly * (1 + spreadOf(rates) / 100)) };
}

/** The door/machine choices priced for one tier × capacity. */
export function pricedOptions(
  rates: ElevatorRateCard | null | undefined,
  tier: Tier,
  capacity: Capacity,
): { doors: DoorType[]; machines: MachineType[] } {
  if (!rates || !Array.isArray(rates.items)) return { doors: [], machines: [] };
  const { doors, machines } = offeredOptions(rates.items);
  const priced = (doorType: DoorType, machineType: MachineType) =>
    computeElevatorEstimate(
      { buildingType: "RESIDENTIAL", floors: MIN_FLOORS, capacity, tier, doorType, machineType },
      rates,
    ) !== null;
  return {
    doors: doors.filter((d) => machines.some((m) => priced(d, m))),
    machines: machines.filter((m) => doors.some((d) => priced(d, m))),
  };
}

/** Tier × capacity combinations the card can price (for disabling options). */
export function isCellPriced(rates: ElevatorRateCard | null | undefined, tier: Tier, capacity: Capacity): boolean {
  return pricedOptions(rates, tier, capacity).doors.length > 0;
}

/** The first priced combination, preferring the given one — for sensible defaults. */
export function firstPricedCell(
  rates: ElevatorRateCard | null | undefined,
  prefer: { tier: Tier; capacity: Capacity },
): { tier: Tier; capacity: Capacity } {
  if (!rates || isCellPriced(rates, prefer.tier, prefer.capacity)) return prefer;
  for (const capacity of [prefer.capacity, ...CAPACITIES]) {
    for (const tier of [prefer.tier, ...TIERS]) {
      if (isCellPriced(rates, tier, capacity)) return { tier, capacity };
    }
  }
  return prefer;
}

const SERVICE_BUILDING: Record<CalculatorBuildingType, string> = {
  RESIDENTIAL: "RESIDENTIAL",
  VILLA: "RESIDENTIAL",
  COMMERCIAL: "COMMERCIAL",
  HOSPITAL: "MEDICAL",
};

/**
 * The booking wizard, prefilled with what the visitor already told the
 * calculator (read by app/services/book/BookServiceContent.tsx).
 */
export function bookingHref(
  kind: "installation" | "maintenance",
  input: Partial<ElevatorEstimateInput> & { buildingType: CalculatorBuildingType; floors: number },
): string {
  const floors = clampFloors(input.floors, input.buildingType);
  const params = new URLSearchParams({
    type: kind === "installation" ? "NEW_INSTALLATION" : "MAINTENANCE_CONTRACT",
    buildingType: SERVICE_BUILDING[input.buildingType],
    floors: String(floors),
    stops: String(floors + 1),
  });
  if (input.capacity) params.set("capacityKg", String(input.capacity));
  if (kind === "installation" && input.doorType) {
    params.set("doorType", input.doorType === "AUTOMATIC" ? "أوتوماتيك" : "نصف أوتوماتيك");
  }
  return `/services/book?${params.toString()}`;
}
