/**
 * The cabin design's finish-group label. On a passenger, bed or freight car the
 * cabin has no door leaves (the leaves are the landing door's), so the
 * DOOR_STYLE group finishes the door frame (حلق) and reads that way; a HOME car
 * keeps the catalog's group name. Mirrors frontend-client's lib/cabin/finish-labels.
 */
export const DOOR_FRAME_FINISH_AR = "تشطيب حلق الباب";

export function cabinFinishGroupAr(
  elevatorType: string | null | undefined,
  line: { groupCode?: string | null; groupName?: string | null; groupNameAr?: string | null },
): string {
  if (elevatorType !== "HOME" && line.groupCode === "DOOR_STYLE") return DOOR_FRAME_FINISH_AR;
  return line.groupNameAr || line.groupName || "";
}
