import { offerRequestHref } from "@/lib/services/offer-request";
import type { LiftChoice } from "./price";
import type { LiftBuilding } from "./wish";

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
