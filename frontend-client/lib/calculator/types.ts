/**
 * The price calculator's public contract (backend/src/calculator/
 * elevator-estimate.ts). The admin's rate card never leaves the server:
 * GET /client/calculator/config says which choices are priced, and
 * GET /client/calculator/estimate turns one set of choices into a total
 * range — no item, factor or breakdown.
 */

export const TIERS = ["ECONOMY", "STANDARD", "PREMIUM"] as const;
export type Tier = (typeof TIERS)[number];

export const CAPACITIES = [320, 450, 630, 1000] as const;
export type Capacity = (typeof CAPACITIES)[number];

export const MAINTENANCE_BANDS = ["upTo5", "from6To10", "from11"] as const;
export type MaintenanceBand = (typeof MAINTENANCE_BANDS)[number];

export const BUILDING_TYPES = ["RESIDENTIAL", "VILLA", "COMMERCIAL", "HOSPITAL"] as const;
export type CalculatorBuildingType = (typeof BUILDING_TYPES)[number];

export type DoorType = "SEMI_AUTOMATIC" | "AUTOMATIC";
export type MachineType = "GEARED" | "GEARLESS";

/** The door/machine choices priced for one tier × capacity (empty = not priced). */
export interface PricedOptions {
  doors: DoorType[];
  machines: MachineType[];
}

export type CalculatorOptions = Record<Tier, Record<`${Capacity}`, PricedOptions>>;

export type CalculatorConfig =
  | { enabled: false }
  | {
      enabled: true;
      elevatorEnabled: boolean;
      maintenanceEnabled: boolean;
      options: CalculatorOptions;
    };

export type EstimateQuery =
  | {
      mode: "installation";
      buildingType: CalculatorBuildingType;
      floors: number;
      capacity: Capacity;
      tier: Tier;
      doorType: DoorType;
      machineType: MachineType;
    }
  | { mode: "maintenance"; buildingType: CalculatorBuildingType; floors: number; tier: Tier };

/** A total range — the only price the storefront ever sees. */
export interface CalculatorEstimate {
  stops: number;
  low: number;
  high: number;
  /** Maintenance only. */
  band?: MaintenanceBand;
}

export type EstimateResponse = { priced: false } | ({ priced: true } & CalculatorEstimate);

/** One priced cell of GET /client/calculator/table. */
export interface PriceTableRow extends CalculatorEstimate {
  floors: number;
  tier: Tier;
  capacity: `${Capacity}`;
  doorType: DoorType;
  machineType: MachineType;
}

export type PriceTableResponse = { enabled: false } | { enabled: true; updatedAt: string | null; rows: PriceTableRow[] };

export const TIER_LABELS: Record<Tier, { title: string; hint: string }> = {
  ECONOMY: { title: "اقتصادي", hint: "مكونات صيني ومحلي" },
  STANDARD: { title: "متوسط", hint: "مكونات تركي" },
  PREMIUM: { title: "فاخر", hint: "مكونات إيطالي وأوروبي" },
};

export const CAPACITY_PERSONS: Record<Capacity, number> = { 320: 4, 450: 6, 630: 8, 1000: 13 };

export const BUILDING_LABELS: Record<CalculatorBuildingType, string> = {
  RESIDENTIAL: "عمارة سكنية",
  VILLA: "فيلا / منزل",
  COMMERCIAL: "مبنى تجاري / إداري",
  HOSPITAL: "مستشفى",
};
