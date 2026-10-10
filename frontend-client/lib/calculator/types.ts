/**
 * Storefront mirror of the admin's elevator rate card, served by
 * GET /client/calculator/config (backend/src/calculator/elevator-rates.ts):
 * a list of line items, each fixed or per stop, priced flat, by tier, by
 * capacity or both. Every amount is EGP or null ("not priced yet").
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

type Amount = number | null;

/** How an item's amount is counted. */
export type ItemBasis = "FIXED" | "PER_STOP";

/** When an item is part of the elevator at all. */
export type ItemCondition = "ALWAYS" | "SEMI_AUTOMATIC_DOORS" | "AUTOMATIC_DOORS" | "GEARED" | "GEARLESS";

/** What an item's amount depends on. */
export type ItemVaries = "NONE" | "TIER" | "CAPACITY" | "TIER_CAPACITY";

/**
 * One line of the owner's price list (machine, cabin, doors, labour…).
 * `amounts` is keyed "ALL", by tier, by capacity, or `${tier}_${capacity}`.
 */
export interface PriceItem {
  id: string;
  labelAr: string;
  basis: ItemBasis;
  appliesWhen: ItemCondition;
  varies: ItemVaries;
  amounts: Record<string, Amount>;
}

export interface TierRates {
  maintenance: Record<MaintenanceBand, Amount>;
}

export interface ElevatorRateCard {
  version: 2;
  spreadPercent: number;
  items: PriceItem[];
  tiers: Record<Tier, TierRates>;
}

export type CalculatorConfig =
  | { enabled: false }
  | {
      enabled: true;
      elevatorEnabled: boolean;
      maintenanceEnabled: boolean;
      rates: ElevatorRateCard;
    };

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
