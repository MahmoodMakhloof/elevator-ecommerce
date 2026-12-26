/**
 * What the public endpoints of the price calculator answer, from the owner's price list (./elevator-rates.ts) and the
 * shared arithmetic (./price.ts): the list itself, for the site and for a screen that prices as it is touched; or, for an
 * app that has not been updated, which choices are priced and one lift's range. What the list does not price is said to
 * be unpriced, never guessed.
 */
import { parseStoredElevatorRates, rateCardStatus, type ElevatorRateCard, type RateCardStatus } from "./elevator-rates";
import {
  LIFT_CAPACITIES,
  LIFT_TIERS,
  MAX_LIFT_FLOORS,
  liftEstimate,
  maintenanceBandOf,
  maintenanceEstimate,
  priceListOf,
  pricedChoices,
  stopsOf,
  type LiftCapacity,
  type LiftDoors,
  type LiftMachine,
  type LiftMaintenanceBand,
  type LiftPriceList,
  type LiftTier,
} from "./price";

export const BUILDING_TYPES = ["RESIDENTIAL", "VILLA", "COMMERCIAL", "HOSPITAL"] as const;
export type BuildingType = (typeof BUILDING_TYPES)[number];

export const DOOR_TYPES = ["SEMI_AUTOMATIC", "AUTOMATIC"] as const;
export const MACHINE_TYPES = ["GEARED", "GEARLESS"] as const;

export const MAX_FLOORS = MAX_LIFT_FLOORS;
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
export const stopsForFloors = (floors: number, buildingType: BuildingType): number => stopsOf(clampFloors(floors, buildingType));

export interface ElevatorEstimateInput {
  buildingType: BuildingType;
  /** Floors above ground. */
  floors: number;
  capacity: LiftCapacity;
  tier: LiftTier;
  doorType: LiftDoors;
  machineType: LiftMachine;
}

export interface ElevatorEstimate {
  stops: number;
  /** Displayed range, rounded outward. */
  low: number;
  high: number;
}

export function computeElevatorEstimate(input: ElevatorEstimateInput, card: LiftPriceList | null): ElevatorEstimate | null {
  if (!card) return null;
  const floors = clampFloors(input.floors, input.buildingType);
  const range = liftEstimate(card, { tier: input.tier, capacity: input.capacity, floors, doors: input.doorType, machine: input.machineType });
  return range && { stops: stopsOf(floors), ...range };
}

export interface MaintenanceEstimateInput {
  buildingType: BuildingType;
  floors: number;
  tier: LiftTier;
}

export interface MaintenanceEstimate extends ElevatorEstimate {
  band: LiftMaintenanceBand;
}

export function computeMaintenanceEstimate(input: MaintenanceEstimateInput, card: LiftPriceList | null): MaintenanceEstimate | null {
  if (!card) return null;
  const floors = clampFloors(input.floors, input.buildingType);
  const range = maintenanceEstimate(card, input.tier, floors);
  return range && { stops: stopsOf(floors), band: maintenanceBandOf(stopsOf(floors)), ...range };
}

export type CalculatorOptions = Record<LiftTier, Record<LiftCapacity, { doors: LiftDoors[]; machines: LiftMachine[] }>>;

/** Which choices are priced: for each package and cabin its doors and machines (empty = not offered). */
export const calculatorOptions = (card: LiftPriceList): CalculatorOptions =>
  Object.fromEntries(LIFT_TIERS.map((t) => [t, Object.fromEntries(LIFT_CAPACITIES.map((c) => [c, pricedChoices(card, t, c)]))])) as CalculatorOptions;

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
  const tier = oneOf(q.tier, LIFT_TIERS, "tier");
  if (q.mode === "maintenance") return { mode: "maintenance", buildingType, floors, tier };
  oneOf(q.mode, ["installation"] as const, "mode");
  return {
    mode: "installation",
    buildingType,
    floors,
    tier,
    capacity: oneOf(q.capacity, LIFT_CAPACITIES, "capacity"),
    doorType: oneOf(q.doorType, DOOR_TYPES, "doorType"),
    machineType: oneOf(q.machineType, MACHINE_TYPES, "machineType"),
  };
}

export type PublicEstimate = { priced: false } | ({ priced: true } & ElevatorEstimate) | ({ priced: true } & MaintenanceEstimate);

/** What GET /client/calculator/estimate returns: one total range. */
export function publicEstimate(query: EstimateQuery, card: LiftPriceList | null): PublicEstimate {
  const e = query.mode === "maintenance" ? computeMaintenanceEstimate(query, card) : computeElevatorEstimate(query, card);
  return e ? { priced: true, ...e } : { priced: false };
}

export type PublicCalculatorConfig = { enabled: false } | ({ enabled: true; options: CalculatorOptions } & RateCardStatus);

/** What GET /client/calculator/config returns: whether the calculator is on, and which choices it prices. */
export function publicCalculatorConfig(raw: string | null | undefined): PublicCalculatorConfig {
  const card = parseStoredElevatorRates(raw);
  if (!card) return { enabled: false };
  const status = rateCardStatus(card);
  if (!status.elevatorEnabled && !status.maintenanceEnabled) return { enabled: false };
  return { enabled: true, ...status, options: calculatorOptions(card) };
}

export type PublicPriceList = { enabled: false } | ({ enabled: true; updatedAt: string | null } & RateCardStatus & LiftPriceList);

/**
 * What GET /client/calculator/price-list returns: the list as it is published, so a screen can price while it is being
 * touched. Prices of whole lifts only: there is no cost, margin or earlier card in it.
 */
export function publicPriceList(card: ElevatorRateCard | null, updatedAt: Date | null = null): PublicPriceList {
  if (!card) return { enabled: false };
  const status = rateCardStatus(card);
  if (!status.elevatorEnabled && !status.maintenanceEnabled) return { enabled: false };
  return { enabled: true, updatedAt: updatedAt?.toISOString() ?? null, ...status, ...priceListOf(card) };
}
