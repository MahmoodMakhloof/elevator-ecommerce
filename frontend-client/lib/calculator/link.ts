/**
 * Where a choice made on the calculator goes: into the page's fragment (a table's cell, or a price sent to a neighbour),
 * and into the request that asks companies for offers. A fragment is not an address of its own to a search engine.
 */
import { offerRequestHref } from "@/lib/services/offer-request";
import { LIFT_CAPACITIES, LIFT_TIERS, type LiftChoice } from "./price";
import { LIFT_BUILDINGS, clampLiftFloors, type LiftBuilding, type LiftWish } from "./wish";

/** «#floors=6&cabin=450&package=STANDARD»; what is not given stays the visitor's to choose. */
export function liftHash(lift: Partial<LiftChoice> & { building?: LiftBuilding }): string {
  const p = new URLSearchParams();
  const put = (key: string, v: string | number | undefined) => v !== undefined && p.set(key, String(v));
  put("floors", lift.floors);
  put("cabin", lift.capacity);
  put("package", lift.tier);
  put("doors", lift.doors);
  put("machine", lift.machine);
  put("building", lift.building);
  return `#${p}`;
}

/** What a fragment says about the lift; null when it is not one of ours. A value it does not know is left out. */
export function readLiftHash(hash: string): Partial<LiftWish> | null {
  const p = new URLSearchParams(hash.replace(/^#/, ""));
  const floors = Number(p.get("floors"));
  if (!Number.isInteger(floors) || floors < 1) return null;
  const known = <T extends string>(key: string, among: readonly T[]): T | undefined => among.find((v) => v === p.get(key));
  const building = known("building", LIFT_BUILDINGS);
  const said = {
    building,
    tier: known("package", LIFT_TIERS),
    capacity: known("cabin", LIFT_CAPACITIES),
    doors: known("doors", ["SEMI_AUTOMATIC", "AUTOMATIC"] as const),
    machine: known("machine", ["GEARED", "GEARLESS"] as const),
  };
  return { floors: clampLiftFloors(floors, building ?? "RESIDENTIAL"), ...Object.fromEntries(Object.entries(said).filter(([, v]) => v !== undefined)) };
}

/**
 * The offers request, with what the visitor chose already in it. Montra does not install or maintain lifts itself:
 * verified companies and technicians send their offers.
 */
export function requestHref(building: LiftBuilding, floors: number, lift?: LiftChoice): string {
  return offerRequestHref(lift ? "installation" : "maintenance", {
    buildingType: building,
    floors,
    ...(lift && { capacityKg: Number(lift.capacity), doorType: lift.doors, machineType: lift.machine, tier: lift.tier }),
  });
}
