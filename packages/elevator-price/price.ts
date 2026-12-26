/**
 * What a lift costs, from a price list the trade fills by heart: the installed price of a five-floor building for each
 * package and cabin, what one floor more adds, and what other doors or another machine add. The server, the admin's
 * screen, the site and the app read this same file, so every screen says the same number.
 *
 * Arithmetic only: no price is written here, and what the list does not price is null, never a guess.
 */

export const LIFT_TIERS = ["ECONOMY", "STANDARD", "PREMIUM"] as const;
export type LiftTier = (typeof LIFT_TIERS)[number];

/** Cabin sizes by load in kilograms. */
export const LIFT_CAPACITIES = ["320", "450", "630", "1000"] as const;
export type LiftCapacity = (typeof LIFT_CAPACITIES)[number];
export const LIFT_PERSONS: Record<LiftCapacity, number> = { "320": 4, "450": 6, "630": 8, "1000": 13 };

export type LiftDoors = "SEMI_AUTOMATIC" | "AUTOMATIC";
export type LiftMachine = "GEARED" | "GEARLESS";

/** The building the prices are written for: five floors above the ground floor, six stops. */
export const REFERENCE_FLOORS = 5;
export const MAX_LIFT_FLOORS = 40;

export const LIFT_MAINTENANCE_BANDS = ["upTo5", "from6To10", "from11"] as const;
export type LiftMaintenanceBand = (typeof LIFT_MAINTENANCE_BANDS)[number];

export type LiftAmount = number | null;

export interface LiftPackage {
  /** What the package comes with: its prices are for these doors and this machine. */
  doors: LiftDoors;
  machine: LiftMachine;
  /** The lift, supplied and installed, in the reference building. null: not offered. */
  prices: Record<LiftCapacity, LiftAmount>;
  /** One floor more, or one less. */
  perFloor: LiftAmount;
  /** A month of maintenance, by number of stops. */
  maintenance: Record<LiftMaintenanceBand, LiftAmount>;
}

export interface LiftPriceList {
  packages: Record<LiftTier, LiftPackage>;
  /** Automatic doors in place of semi-automatic ones: the cabin's own door, and each landing's. */
  automaticDoors: { cabin: LiftAmount; perStop: LiftAmount };
  /** A gearless machine in place of a geared one. */
  gearless: LiftAmount;
  /** The tallest building a cabin is offered for, in floors above ground. */
  maxFloors: Record<LiftCapacity, number>;
  /** The tallest building a geared machine serves; above it every package comes with a gearless one. */
  gearedMaxFloors: number;
  /** What is shown runs from the price to this much over it. */
  spreadPercent: number;
}

export interface LiftChoice {
  tier: LiftTier;
  capacity: LiftCapacity;
  /** Floors above the ground floor. */
  floors: number;
  doors: LiftDoors;
  machine: LiftMachine;
}

export interface LiftRange {
  low: number;
  high: number;
}

const none = <K extends string>(keys: readonly K[]) => Object.fromEntries(keys.map((k) => [k, null])) as Record<K, LiftAmount>;

/** The three packages, and not a single price: where an owner starts, and what a screen works from while nothing is priced. */
export function emptyPriceList(): LiftPriceList {
  const own = (best: boolean): LiftPackage => ({
    doors: best ? "AUTOMATIC" : "SEMI_AUTOMATIC",
    machine: best ? "GEARLESS" : "GEARED",
    prices: none<LiftCapacity>(LIFT_CAPACITIES),
    perFloor: null,
    maintenance: none<LiftMaintenanceBand>(LIFT_MAINTENANCE_BANDS),
  });
  return {
    packages: { ECONOMY: own(false), STANDARD: own(false), PREMIUM: own(true) },
    automaticDoors: { cabin: null, perStop: null },
    gearless: null,
    // Small cabins do not serve tall buildings, and a tower's fast lift is priced by quotation; the owner may say otherwise.
    maxFloors: { "320": 6, "450": 10, "630": 20, "1000": 20 },
    gearedMaxFloors: 15,
    spreadPercent: 10,
  };
}

/** Only the list's own fields, of an object that holds more. */
export const priceListOf = ({ packages, automaticDoors, gearless, maxFloors, gearedMaxFloors, spreadPercent }: LiftPriceList): LiftPriceList => ({
  packages,
  automaticDoors,
  gearless,
  maxFloors,
  gearedMaxFloors,
  spreadPercent,
});

/** The ground floor, and every floor above it. */
export const stopsOf = (floors: number): number => floors + 1;

/** What automatic doors add to a building of `floors` floors that has semi-automatic ones. */
export function automaticDoorsExtra(list: LiftPriceList, floors: number): LiftAmount {
  const { cabin, perStop } = list.automaticDoors;
  return perStop === null ? null : (cabin ?? 0) + perStop * stopsOf(floors);
}

/** The choice's difference from what its package comes with; null when the list does not price it. */
function difference(list: LiftPriceList, c: LiftChoice): LiftAmount {
  const own = list.packages[c.tier];
  let sum = 0;
  if (c.doors !== own.doors) {
    const extra = automaticDoorsExtra(list, c.floors);
    if (extra === null) return null;
    sum += c.doors === "AUTOMATIC" ? extra : -extra;
  }
  if (c.machine !== own.machine) {
    if (list.gearless === null) return null;
    sum += c.machine === "GEARLESS" ? list.gearless : -list.gearless;
  }
  return sum;
}

/** The installed price of one lift, before rounding; null when the list does not offer or price it. */
export function liftPrice(list: LiftPriceList, c: LiftChoice): LiftAmount {
  const own = list.packages[c.tier];
  const base = own.prices[c.capacity];
  if (base === null || c.floors > list.maxFloors[c.capacity]) return null;
  if (c.machine === "GEARED" && c.floors > list.gearedMaxFloors) return null;
  const away = c.floors - REFERENCE_FLOORS;
  if (away !== 0 && own.perFloor === null) return null;
  const other = difference(list, c);
  if (other === null) return null;
  const total = base + away * (own.perFloor ?? 0) + other;
  return total > 0 ? total : null;
}

/** The lift as its package comes in a building this high. */
export const packageChoice = (list: LiftPriceList, tier: LiftTier, capacity: LiftCapacity, floors: number): LiftChoice => ({
  tier,
  capacity,
  floors,
  doors: list.packages[tier].doors,
  machine: floors > list.gearedMaxFloors ? "GEARLESS" : list.packages[tier].machine,
});

/** Rounded outward to a step that reads as an estimate, not a quote. */
export function liftRange(price: number, spreadPercent: number): LiftRange {
  const top = price * (1 + spreadPercent / 100);
  const step = price >= 10_000 ? 1000 : price >= 1000 ? 50 : 1;
  // Epsilon: 1500 × 1.1 is 1650.0000000000002 in floating point.
  return { low: Math.floor(price / step + 1e-9) * step, high: Math.ceil(top / step - 1e-9) * step };
}

/** The shown range of one lift; null when the list does not price it. */
export function liftEstimate(list: LiftPriceList, c: LiftChoice): LiftRange | null {
  const price = liftPrice(list, c);
  return price === null ? null : liftRange(price, list.spreadPercent);
}

export function maintenanceBandOf(stops: number): LiftMaintenanceBand {
  if (stops <= 5) return "upTo5";
  if (stops <= 10) return "from6To10";
  return "from11";
}

/** The shown range of a month's maintenance; null when the list does not price it. */
export function maintenanceEstimate(list: LiftPriceList, tier: LiftTier, floors: number): LiftRange | null {
  const monthly = list.packages[tier].maintenance[maintenanceBandOf(stopsOf(floors))];
  return monthly === null || monthly <= 0 ? null : liftRange(monthly, list.spreadPercent);
}

/** Doors and machines the list can price for one package and cabin. */
export function pricedChoices(list: LiftPriceList, tier: LiftTier, capacity: LiftCapacity, floors = 2): { doors: LiftDoors[]; machines: LiftMachine[] } {
  const own = list.packages[tier];
  const can = (doors: LiftDoors, machine: LiftMachine) => liftPrice(list, { tier, capacity, floors, doors, machine }) !== null;
  return {
    doors: ([own.doors, own.doors === "AUTOMATIC" ? "SEMI_AUTOMATIC" : "AUTOMATIC"] as LiftDoors[]).filter((d) => can(d, own.machine)),
    machines: ([own.machine, own.machine === "GEARLESS" ? "GEARED" : "GEARLESS"] as LiftMachine[]).filter((m) => can(own.doors, m)),
  };
}

/** Something in the list a customer would find odd. */
export type LiftWarning =
  | { kind: "BIGGER_IS_CHEAPER"; tier: LiftTier; capacity: LiftCapacity; than: LiftCapacity }
  | { kind: "BETTER_IS_CHEAPER"; tier: LiftTier; than: LiftTier; capacity: LiftCapacity }
  | { kind: "NO_FLOOR_PRICE"; tier: LiftTier }
  | { kind: "FEW_FLOORS_FREE"; tier: LiftTier; capacity: LiftCapacity }
  | { kind: "NO_DOORS_PRICE" }
  | { kind: "NO_MACHINE_PRICE" };

export function liftWarnings(list: LiftPriceList): LiftWarning[] {
  const out: LiftWarning[] = [];
  const offered = LIFT_TIERS.filter((t) => LIFT_CAPACITIES.some((c) => list.packages[t].prices[c] !== null));
  for (const tier of offered) {
    const { prices, perFloor } = list.packages[tier];
    const sizes = LIFT_CAPACITIES.filter((c) => prices[c] !== null);
    for (let i = 1; i < sizes.length; i++) {
      if (prices[sizes[i]]! <= prices[sizes[i - 1]]!) out.push({ kind: "BIGGER_IS_CHEAPER", tier, capacity: sizes[i], than: sizes[i - 1] });
    }
    if (perFloor === null) out.push({ kind: "NO_FLOOR_PRICE", tier });
    else if (sizes.length && liftPrice(list, packageChoice(list, tier, sizes[0], 1)) === null) out.push({ kind: "FEW_FLOORS_FREE", tier, capacity: sizes[0] });
  }
  for (let i = 1; i < offered.length; i++) {
    for (const capacity of LIFT_CAPACITIES) {
      const better = list.packages[offered[i]].prices[capacity];
      const plain = list.packages[offered[i - 1]].prices[capacity];
      if (better !== null && plain !== null && better <= plain) out.push({ kind: "BETTER_IS_CHEAPER", tier: offered[i], than: offered[i - 1], capacity });
    }
  }
  if (offered.length && list.automaticDoors.perStop === null) out.push({ kind: "NO_DOORS_PRICE" });
  if (offered.length && list.gearless === null) out.push({ kind: "NO_MACHINE_PRICE" });
  return out;
}

const nearest = (n: number, step: number) => Math.round(n / step) * step;
const each = (v: LiftAmount, change: (n: number) => number): LiftAmount => (v === null ? null : change(v));
const pricesBy = (own: LiftPackage, ratio: number): Pick<LiftPackage, "prices" | "perFloor"> => ({
  prices: Object.fromEntries(LIFT_CAPACITIES.map((c) => [c, each(own.prices[c], (n) => nearest(n * ratio, 1000))])) as LiftPackage["prices"],
  perFloor: each(own.perFloor, (n) => nearest(n * ratio, 500)),
});

/** Every lift price up or down by a percentage (maintenance is left alone). */
export function changeAll(list: LiftPriceList, percent: number): LiftPriceList {
  const ratio = 1 + percent / 100;
  return {
    ...list,
    packages: Object.fromEntries(LIFT_TIERS.map((t) => [t, { ...list.packages[t], ...pricesBy(list.packages[t], ratio) }])) as LiftPriceList["packages"],
    automaticDoors: {
      cabin: each(list.automaticDoors.cabin, (n) => nearest(n * ratio, 500)),
      perStop: each(list.automaticDoors.perStop, (n) => nearest(n * ratio, 500)),
    },
    gearless: each(list.gearless, (n) => nearest(n * ratio, 500)),
  };
}

/**
 * The list moved so that a real quotation comes out as it was written: the quoted package's prices, or those of every
 * package in `tiers`, by the same ratio. null when the list cannot price that lift.
 */
export function fitPrices(list: LiftPriceList, quoted: LiftChoice, paid: number, tiers: readonly LiftTier[] = [quoted.tier]): LiftPriceList | null {
  const price = liftPrice(list, quoted);
  const other = difference(list, quoted);
  if (price === null || other === null || price - other <= 0 || paid - other <= 0) return null;
  const ratio = (paid - other) / (price - other);
  const moved = Object.fromEntries(tiers.map((t) => [t, { ...list.packages[t], ...pricesBy(list.packages[t], ratio) }]));
  return { ...list, packages: { ...list.packages, ...moved } };
}
