import { cabinCarriesDoorLeaves } from "./geometry";
import type { CabinRenderSlot, ElevatorType } from "./types";

/**
 * On a passenger, bed or freight car the cabin has no door leaves (see
 * `cabinCarriesDoorLeaves`), so what the DOOR_STYLE group actually finishes is
 * the door frame (حلق). Wherever the design's finishes are listed for one of
 * those types, the group reads "Door frame finish"; a HOME car keeps the
 * catalog's own group name. Pricing is untouched — this is a label only.
 */
export const DOOR_FRAME_FINISH = { en: "Door frame finish", ar: "تشطيب حلق الباب" } as const;

/** The group that finishes the door: `renderSlot` DOOR first, the legacy code otherwise. */
export function isDoorFinishGroup(group: { code?: string | null; renderSlot?: CabinRenderSlot | null }): boolean {
  if (group.renderSlot) return group.renderSlot === "DOOR";
  return group.code === "DOOR_STYLE";
}

/** The finish group's display name for this elevator type and locale. */
export function finishGroupName(
  elevatorType: ElevatorType | null | undefined,
  group: { code?: string | null; renderSlot?: CabinRenderSlot | null; name: string; nameAr?: string | null },
  locale: "ar" | "en",
): string {
  if (!cabinCarriesDoorLeaves(elevatorType) && isDoorFinishGroup(group)) return DOOR_FRAME_FINISH[locale];
  return locale === "ar" && group.nameAr ? group.nameAr : group.name;
}
