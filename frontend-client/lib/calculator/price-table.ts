import {
  LIFT_CAPACITIES,
  LIFT_TIERS,
  liftEstimate,
  packageChoice,
  type LiftCapacity,
  type LiftChoice,
  type LiftPriceList,
  type LiftRange,
  type LiftTier,
} from "./price";

/** Floor counts people search for: «سعر اسانسير 4 ادوار» … «12 دور». */
export const TABLE_FLOORS = [2, 3, 4, 5, 6, 7, 8, 10, 12];

/** One priced cell: a package as it comes, with its doors and machine. */
export type PriceRow = LiftChoice & LiftRange;

/** Every package and cabin the list prices at these heights. */
export function priceRows(list: LiftPriceList, floors: number[]): PriceRow[] {
  return LIFT_TIERS.flatMap((tier) =>
    LIFT_CAPACITIES.flatMap((capacity) =>
      floors.flatMap((f) => {
        const lift = packageChoice(list, tier, capacity, f);
        const range = liftEstimate(list, lift);
        return range ? [{ ...lift, ...range }] : [];
      }),
    ),
  );
}

/** The tier a floors × capacity table shows: the middle one, or the first priced. */
export function tableTier(rows: PriceRow[], prefer: LiftTier = "STANDARD"): LiftTier | null {
  return [prefer, ...LIFT_TIERS].find((t) => rows.some((r) => r.tier === t)) ?? null;
}

export const tableCapacities = (rows: PriceRow[]): LiftCapacity[] => LIFT_CAPACITIES.filter((c) => rows.some((r) => r.capacity === c));
export const tableFloors = (rows: PriceRow[]): number[] => [...new Set(rows.map((r) => r.floors))].sort((a, b) => a - b);
export const cellFor = (rows: PriceRow[], floors: number, tier: LiftTier, capacity: LiftCapacity): PriceRow | null =>
  rows.find((r) => r.floors === floors && r.tier === tier && r.capacity === capacity) ?? null;
