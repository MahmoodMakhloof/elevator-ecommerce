/**
 * What a visitor has said about the lift so far, and the lift the calculator prices from it: what he has not chosen is
 * the usual one in his building, and what the list does not offer there is the nearest it does. The site's and the
 * app's calculator read this same file.
 */
import {
  LIFT_CAPACITIES,
  LIFT_TIERS,
  MAX_LIFT_FLOORS,
  liftPrice,
  packageChoice,
  type LiftAmount,
  type LiftCapacity,
  type LiftChoice,
  type LiftDoors,
  type LiftMachine,
  type LiftPriceList,
  type LiftRange,
  type LiftTier,
} from "./price";

export const LIFT_BUILDINGS = ["RESIDENTIAL", "VILLA", "COMMERCIAL", "HOSPITAL"] as const;
export type LiftBuilding = (typeof LIFT_BUILDINGS)[number];

/** Where each kind of building starts: its heights, its usual cabin, and the doors it needs whatever the package. */
const USUAL: Record<LiftBuilding, { min: number; floors: number; max: number; capacity: LiftCapacity; doors?: LiftDoors }> = {
  RESIDENTIAL: { min: 2, floors: 5, max: MAX_LIFT_FLOORS, capacity: "450" },
  // From the ground floor to the first is common in a house; more than six floors is not a house.
  VILLA: { min: 1, floors: 3, max: 6, capacity: "320" },
  COMMERCIAL: { min: 2, floors: 5, max: MAX_LIFT_FLOORS, capacity: "630", doors: "AUTOMATIC" },
  HOSPITAL: { min: 2, floors: 5, max: MAX_LIFT_FLOORS, capacity: "1000", doors: "AUTOMATIC" },
};

export interface LiftWish {
  building: LiftBuilding;
  /** Floors above the ground floor. */
  floors: number;
  tier: LiftTier;
  /** null: not said, so the usual one. */
  capacity: LiftCapacity | null;
  doors: LiftDoors | null;
  machine: LiftMachine | null;
}

export const floorsOf = (building: LiftBuilding): { min: number; max: number } => USUAL[building];

export function clampLiftFloors(floors: number, building: LiftBuilding): number {
  const { min, max } = USUAL[building];
  return Number.isFinite(floors) ? Math.min(max, Math.max(min, Math.round(floors))) : min;
}

/** The same wish in another kind of building: its height is kept where such a building can have it. */
export function inBuilding(wish: LiftWish, building: LiftBuilding): LiftWish {
  return { ...wish, building, floors: clampLiftFloors(wish.floors, building) === wish.floors ? wish.floors : USUAL[building].floors };
}

/** The cabins a package offers in a building this high. */
export const cabinsFor = (list: LiftPriceList, tier: LiftTier, floors: number): LiftCapacity[] =>
  LIFT_CAPACITIES.filter((c) => list.packages[tier].prices[c] !== null && floors <= list.maxFloors[c]);

/** The lift a wish comes to, in its own package or in another one to compare with. */
export function wishedLift(list: LiftPriceList, wish: LiftWish, tier: LiftTier = wish.tier): LiftChoice {
  const usual = USUAL[wish.building];
  const floors = clampLiftFloors(wish.floors, wish.building);
  const wanted = wish.capacity ?? usual.capacity;
  const offered = cabinsFor(list, tier, floors);
  const capacity = offered.find((c) => Number(c) >= Number(wanted)) ?? offered[offered.length - 1] ?? wanted;
  const own = packageChoice(list, tier, capacity, floors);
  const lift = (doors: LiftDoors, machine: LiftMachine): LiftChoice => ({ tier, capacity, floors, doors, machine });
  const doors = wish.doors ?? usual.doors ?? own.doors;
  const machine = wish.machine ?? own.machine;
  const tries = [lift(doors, machine), lift(doors, own.machine), lift(own.doors, machine), lift(own.doors, own.machine)];
  return tries.find((c) => liftPrice(list, c) !== null) ?? tries[0];
}

/** What another choice would add to the price, or take off it; null when the list does not price it. */
export function priceChange(list: LiftPriceList, lift: LiftChoice, other: Partial<LiftChoice>): LiftAmount {
  const now = liftPrice(list, lift);
  const then = liftPrice(list, { ...lift, ...other });
  return now === null || then === null ? null : then - now;
}

/** Each flat's part of the total, rounded outward to a hundred. */
export const perFlat = (total: LiftRange, flats: number): LiftRange => ({
  low: Math.floor(total.low / flats / 100) * 100,
  high: Math.ceil(total.high / flats / 100) * 100,
});

/** The words a lift is written with in an address: `floors=6&cabin=450&package=STANDARD`. */
const WORDS = { floors: "floors", capacity: "cabin", tier: "package", doors: "doors", machine: "machine", building: "building" } as const;
type InAddress = Partial<LiftChoice> & { building?: LiftBuilding };

/** A lift for an address, to open the calculator with it; what is not given stays the visitor's to choose. */
export const liftAddress = (lift: InAddress): string =>
  (Object.keys(WORDS) as (keyof typeof WORDS)[]).flatMap((k) => (lift[k] === undefined ? [] : [`${WORDS[k]}=${lift[k]}`])).join("&");

/** What an address says about the lift; null when it speaks of none. A value that is not known is left out. */
export function liftInAddress(address: string): Partial<LiftWish> | null {
  const said = new Map(address.replace(/^.*[?#]/, "").split("&").map((pair) => pair.split("=") as [string, string | undefined]));
  const floors = Number(said.get(WORDS.floors));
  if (!Number.isInteger(floors) || floors < 1) return null;
  const known = <T extends string>(word: string, among: readonly T[]): T | undefined => among.find((v) => v === said.get(word));
  const building = known(WORDS.building, LIFT_BUILDINGS);
  const rest = {
    building,
    tier: known(WORDS.tier, LIFT_TIERS),
    capacity: known(WORDS.capacity, LIFT_CAPACITIES),
    doors: known(WORDS.doors, ["SEMI_AUTOMATIC", "AUTOMATIC"] as const),
    machine: known(WORDS.machine, ["GEARED", "GEARLESS"] as const),
  };
  return { floors: clampLiftFloors(floors, building ?? "RESIDENTIAL"), ...Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined)) };
}
