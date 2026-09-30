/**
 * Elevator price calculator arithmetic — pure, shared by the calculator page,
 * the scenario pages and their tests.
 *
 * Every amount comes from the admin's rate card; this module only adds them
 * up. A missing cell makes the whole estimate null, so the page falls back to
 * "اطلب عرض سعر" instead of showing a partial (too-low) number.
 */
import type {
  CalculatorBuildingType,
  Capacity,
  DoorType,
  ElevatorRateCard,
  MachineType,
  MaintenanceBand,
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

export type EstimateLineKey = "equipment" | "extraStops" | "doors" | "machine" | "installation";

export interface EstimateLine {
  key: EstimateLineKey;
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

export function computeElevatorEstimate(
  input: ElevatorEstimateInput,
  rates: ElevatorRateCard | null | undefined,
): ElevatorEstimate | null {
  if (!rates) return null;
  const tier = rates.tiers?.[input.tier];
  const cell = tier?.capacities?.[`${input.capacity}`];
  if (!tier || !cell || cell.base == null || cell.base <= 0 || cell.perExtraStop == null) return null;
  const { fixed, perStop } = rates.installation ?? { fixed: null, perStop: null };
  if (fixed == null || perStop == null) return null;

  const stops = stopsForFloors(input.floors, input.buildingType);
  const baseStops = rates.baseStops > 0 ? rates.baseStops : 4;
  const lines: EstimateLine[] = [
    { key: "equipment", labelAr: `المعدات الأساسية (حتى ${baseStops} وقفات)`, amount: cell.base },
  ];

  const extra = Math.max(0, stops - baseStops);
  if (extra > 0) {
    lines.push({ key: "extraStops", labelAr: `وقفات إضافية (${extra})`, amount: extra * cell.perExtraStop });
  }

  if (input.doorType === "AUTOMATIC") {
    if (tier.automaticDoorPerStop == null) return null;
    lines.push({
      key: "doors",
      labelAr: `أبواب أوتوماتيك (${stops} وقفات)`,
      amount: stops * tier.automaticDoorPerStop,
    });
  }

  if (input.machineType === "GEARLESS") {
    if (tier.gearlessFlat == null) return null;
    lines.push({ key: "machine", labelAr: "فرق ماكينة جيرلس", amount: tier.gearlessFlat });
  }

  lines.push({ key: "installation", labelAr: "التركيب والتشغيل", amount: fixed + perStop * stops });

  const total = lines.reduce((n, l) => n + l.amount, 0);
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

/** Tier × capacity combinations the card can price (for disabling options). */
export function isCellPriced(rates: ElevatorRateCard | null | undefined, tier: Tier, capacity: Capacity): boolean {
  const cell = rates?.tiers?.[tier]?.capacities?.[`${capacity}`];
  return Boolean(cell && cell.base != null && cell.base > 0 && cell.perExtraStop != null);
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
