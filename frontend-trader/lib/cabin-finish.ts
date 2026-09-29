/**
 * Whether a design line's finish group is the door frame's. On a passenger,
 * bed or freight car the cabin has no door leaves (they are the landing
 * door's), so the DOOR_STYLE group finishes the door frame (حلق) and the job
 * sheet labels it that way; a HOME car keeps the catalog's group name.
 */
export function isDoorFrameFinish(elevatorType: string | null | undefined, groupCode: string | null | undefined): boolean {
  return elevatorType !== 'HOME' && groupCode === 'DOOR_STYLE'
}
