import { CAPACITIES, TIERS, type Capacity, type PriceTableRow, type Tier } from "./types";

/** Floor counts people search for: «سعر اسانسير 4 ادوار» … «12 دور». */
export const TABLE_FLOORS = [2, 3, 4, 5, 6, 7, 8, 10, 12];

/** The tier a floors × capacity table shows: the middle one, or the first priced. */
export function tableTier(rows: PriceTableRow[], prefer: Tier = "STANDARD"): Tier | null {
  return [prefer, ...TIERS].find((t) => rows.some((r) => r.tier === t)) ?? null;
}

/** Priced capacities in order, for one tier (or any tier). */
export function tableCapacities(rows: PriceTableRow[], tier?: Tier): Capacity[] {
  return CAPACITIES.filter((c) => rows.some((r) => r.capacity === `${c}` && (!tier || r.tier === tier)));
}

export function tableFloors(rows: PriceTableRow[]): number[] {
  return [...new Set(rows.map((r) => r.floors))].sort((a, b) => a - b);
}

export function cellFor(rows: PriceTableRow[], floors: number, tier: Tier, capacity: Capacity): PriceTableRow | null {
  return rows.find((r) => r.floors === floors && r.tier === tier && r.capacity === `${capacity}`) ?? null;
}

/** «دورين», «5 أدوار», «12 دورًا» — floors above the ground floor. */
export function arFloors(n: number): string {
  if (n === 1) return "دور واحد";
  if (n === 2) return "دورين";
  return n <= 10 ? `${n} أدوار` : `${n} دورًا`;
}
