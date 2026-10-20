/**
 * Price calculator helpers shared by the calculator page, the scenario pages
 * and their tests. The arithmetic itself runs on the server
 * (GET /client/calculator/estimate) so the rate card never reaches the
 * browser; this module only knows the floor rules, which choices the config
 * says are priced, and how to ask for an estimate.
 */
import type {
  CalculatorBuildingType,
  CalculatorConfig,
  Capacity,
  DoorType,
  EstimateQuery,
  MachineType,
  MaintenanceBand,
  PricedOptions,
  Tier,
} from "./types";
import { CAPACITIES, TIERS } from "./types";
import type { CalculatorPreset } from "@/content/calculator/types";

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

export const MAINTENANCE_BAND_LABELS: Record<MaintenanceBand, string> = {
  upTo5: "حتى 5 وقفات",
  from6To10: "من 6 لـ 10 وقفات",
  from11: "11 وقفة وأكتر",
};

const NONE: PricedOptions = { doors: [], machines: [] };

/** The door/machine choices priced for one tier × capacity. */
export function pricedOptions(config: CalculatorConfig, tier: Tier, capacity: Capacity): PricedOptions {
  return config.enabled ? (config.options[tier]?.[`${capacity}`] ?? NONE) : NONE;
}

/** Tier × capacity combinations the card can price (for muting options). */
export function isCellPriced(config: CalculatorConfig, tier: Tier, capacity: Capacity): boolean {
  return pricedOptions(config, tier, capacity).doors.length > 0;
}

/** The first priced combination, preferring the given one — for sensible defaults. */
export function firstPricedCell(
  config: CalculatorConfig,
  prefer: { tier: Tier; capacity: Capacity },
): { tier: Tier; capacity: Capacity } {
  if (!config.enabled || isCellPriced(config, prefer.tier, prefer.capacity)) return prefer;
  for (const capacity of [prefer.capacity, ...CAPACITIES]) {
    for (const tier of [prefer.tier, ...TIERS]) {
      if (isCellPriced(config, tier, capacity)) return { tier, capacity };
    }
  }
  return prefer;
}

/** The chosen door/machine, or the first priced one when the choice is not priced. */
export function effectiveChoice(
  options: PricedOptions,
  doorType: DoorType,
  machineType: MachineType,
): { doorType: DoorType; machineType: MachineType } {
  return {
    doorType: options.doors.includes(doorType) ? doorType : (options.doors[0] ?? "SEMI_AUTOMATIC"),
    machineType: options.machines.includes(machineType) ? machineType : (options.machines[0] ?? "GEARED"),
  };
}

/** The query the calculator opens with for a page preset — the server renders its estimate. */
export function initialEstimateQuery(
  config: CalculatorConfig,
  preset: CalculatorPreset,
): EstimateQuery {
  if (preset.mode === "maintenance") {
    return { mode: "maintenance", buildingType: preset.buildingType, floors: preset.floors, tier: preset.tier };
  }
  const { tier, capacity } = firstPricedCell(config, preset);
  return {
    mode: "installation",
    buildingType: preset.buildingType,
    floors: clampFloors(preset.floors, preset.buildingType),
    capacity,
    tier,
    ...effectiveChoice(pricedOptions(config, tier, capacity), "SEMI_AUTOMATIC", "GEARED"),
  };
}

/** The query string for GET /client/calculator/estimate (also the request's identity). */
export function estimateSearch(q: EstimateQuery): string {
  const params = new URLSearchParams({
    mode: q.mode,
    buildingType: q.buildingType,
    floors: String(clampFloors(q.floors, q.buildingType)),
    tier: q.tier,
  });
  if (q.mode === "installation") {
    params.set("capacity", String(q.capacity));
    params.set("doorType", q.doorType);
    params.set("machineType", q.machineType);
  }
  return params.toString();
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
