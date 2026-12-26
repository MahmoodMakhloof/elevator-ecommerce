/**
 * The rate card before the price list (version 2, until December 2026): priced line items (machine, cabin, doors a stop,
 * rails a stop…) times a factor for the quality tier and one for the capacity. Read once, to carry the owner's numbers
 * over: the price list it gives says the same totals for the reference building, to the nearest thousand.
 */
import { LIFT_CAPACITIES, LIFT_TIERS, REFERENCE_FLOORS, stopsOf, type LiftAmount, type LiftCapacity, type LiftDoors, type LiftMachine, type LiftTier } from "./price";

const isObject = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const positive = (v: unknown): LiftAmount => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null);

/** Part of a lift with these doors and this machine. */
function included(when: unknown, doors: LiftDoors, machine: LiftMachine): boolean {
  if (when === "SEMI_AUTOMATIC_DOORS") return doors === "SEMI_AUTOMATIC";
  if (when === "AUTOMATIC_DOORS") return doors === "AUTOMATIC";
  if (when === "GEARED" || when === "GEARLESS") return when === machine;
  return true;
}

function total(card: Record<string, unknown>, tier: LiftTier, capacity: LiftCapacity, floors: number, doors: LiftDoors, machine: LiftMachine): LiftAmount {
  const items = (card.items as unknown[]).filter(isObject);
  const tierFactor = positive(isObject(card.tierFactors) ? card.tierFactors[tier] : null);
  const capacityFactor = positive(isObject(card.capacityFactors) ? card.capacityFactors[capacity] : null);
  // A door or a machine no item speaks of was never offered.
  const names = (a: string, b: string) => items.some((i) => i.appliesWhen === a || i.appliesWhen === b);
  if (names("SEMI_AUTOMATIC_DOORS", "AUTOMATIC_DOORS") && !items.some((i) => i.appliesWhen === `${doors}_DOORS`)) return null;
  if (names("GEARED", "GEARLESS") && !items.some((i) => i.appliesWhen === machine)) return null;
  let sum = 0;
  for (const item of items) {
    if (!included(item.appliesWhen, doors, machine)) continue;
    const price = positive(item.price);
    const byTier = item.byTier === true ? tierFactor : 1;
    const byCapacity = item.byCapacity === true ? capacityFactor : 1;
    if (price === null || byTier === null || byCapacity === null) return null;
    sum += price * byTier * byCapacity * (item.basis === "PER_STOP" ? stopsOf(floors) : 1);
  }
  return sum > 0 ? Math.round(sum) : null;
}

const minus = (a: LiftAmount, b: LiftAmount): LiftAmount => (a === null || b === null || a < b ? null : a - b);
/** To the step a person would write the number in. */
const to = (step: number, v: LiftAmount): LiftAmount => (v === null ? null : Math.round(v / step) * step);

/** The fields of a price list a version-2 card can fill (elevator-rates.ts checks and completes them). */
export function priceListFromVersion2(card: Record<string, unknown>): Record<string, unknown> {
  const maintenance = (tier: LiftTier) => {
    const t = isObject(card.tiers) ? card.tiers[tier] : null;
    return isObject(t) && isObject(t.maintenance) ? t.maintenance : {};
  };
  const packages = Object.fromEntries(
    LIFT_TIERS.map((tier) => {
      // The best package is a gearless lift with automatic doors wherever the old card could price one.
      const best = tier === "PREMIUM" && total(card, tier, "450", REFERENCE_FLOORS, "AUTOMATIC", "GEARLESS") !== null;
      const doors: LiftDoors = best ? "AUTOMATIC" : "SEMI_AUTOMATIC";
      const machine: LiftMachine = best ? "GEARLESS" : "GEARED";
      const at = (capacity: LiftCapacity, floors: number) => total(card, tier, capacity, floors, doors, machine);
      const usual = LIFT_CAPACITIES.find((c) => c === "450" && at(c, REFERENCE_FLOORS) !== null) ?? LIFT_CAPACITIES.find((c) => at(c, REFERENCE_FLOORS) !== null) ?? "450";
      return [
        tier,
        {
          doors,
          machine,
          prices: Object.fromEntries(LIFT_CAPACITIES.map((c) => [c, to(1000, at(c, REFERENCE_FLOORS))])),
          perFloor: to(100, minus(at(usual, REFERENCE_FLOORS + 1), at(usual, REFERENCE_FLOORS))),
          maintenance: maintenance(tier),
        },
      ];
    }),
  );
  // One difference for every package: the middle one's, or the first that has it.
  const difference = (doors: LiftDoors, machine: LiftMachine): LiftAmount => {
    for (const tier of ["STANDARD", "ECONOMY", "PREMIUM"] as const) {
      for (const c of ["450", "630", "320", "1000"] as const) {
        const d = minus(total(card, tier, c, REFERENCE_FLOORS, doors, machine), total(card, tier, c, REFERENCE_FLOORS, "SEMI_AUTOMATIC", "GEARED"));
        if (d !== null) return d;
      }
    }
    return null;
  };
  const doors = difference("AUTOMATIC", "GEARED");
  return {
    packages,
    automaticDoors: { cabin: doors === null ? null : 0, perStop: doors === null ? null : to(100, doors / stopsOf(REFERENCE_FLOORS)) },
    gearless: to(1000, difference("SEMI_AUTOMATIC", "GEARLESS")),
    spreadPercent: card.spreadPercent,
  };
}
