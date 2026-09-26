/**
 * Where the car operating panel (COP — the button panel inside the cabin) sits.
 *
 * The cabin factory supplies the panel and cuts its opening in the wall panel,
 * so the job sheet has to say which wall and where along it. The panel's type
 * is an ordinary catalog option (group CONTROL_PANEL); only its position lives
 * here, stored on the design next to the door placements.
 *
 * Same coordinate model as the doors (see frontend-client/lib/cabin/geometry.ts):
 * offsetMm runs from the wall's start corner to the panel's leading edge;
 * FRONT/BACK walls are `widthMm` long, LEFT/RIGHT are `depthMm` long. The client
 * mirrors these rules so the configurator never offers a spot the server refuses.
 */

export const COP_WALLS = ['FRONT', 'BACK', 'LEFT', 'RIGHT'] as const;
export type CopWall = (typeof COP_WALLS)[number];

/** Width of the panel's wall opening. */
export const COP_WIDTH_MM = 300;
/** Wall left between the panel and a cabin corner when it goes on a side wall. */
export const COP_CORNER_MM = 50;
/** Wall kept between the panel and a door frame, same as between two doors. */
export const COP_DOOR_GAP_MM = 100;

export interface CopPlacement {
  wall: CopWall;
  offsetMm: number;
}

interface Door {
  wall: string;
  offsetMm: number;
  widthMm: number;
}

interface Dims {
  widthMm: number;
  depthMm: number;
}

const wallLength = (wall: string, d: Dims) =>
  wall === 'FRONT' || wall === 'BACK' ? d.widthMm : d.depthMm;

/** Why this panel position cannot be built, or null when it is fine. */
export function copPlacementProblem(cop: CopPlacement, doors: Door[], d: Dims): string | null {
  const length = wallLength(cop.wall, d);
  if (cop.offsetMm < 0 || cop.offsetMm + COP_WIDTH_MM > length) {
    return 'The control panel does not fit on that wall';
  }
  const start = cop.offsetMm;
  const end = cop.offsetMm + COP_WIDTH_MM;
  const clash = doors.some(
    (door) =>
      door.wall === cop.wall &&
      start < door.offsetMm + door.widthMm + COP_DOOR_GAP_MM &&
      end > door.offsetMm - COP_DOOR_GAP_MM,
  );
  return clash ? 'The control panel overlaps a door — move it along the wall' : null;
}

/**
 * The usual spot: on the first door's wall, beside the door on whichever side
 * has more room. Falls back to the far end of a side wall next to that door
 * when the door wall is too full. Null only for a cabin with no door at all.
 */
export function defaultCopPlacement(doors: Door[], d: Dims): CopPlacement | null {
  const door = doors[0];
  if (!door) return null;

  const wall = door.wall as CopWall;
  const length = wallLength(wall, d);
  const before = door.offsetMm - COP_DOOR_GAP_MM - COP_WIDTH_MM;
  const after = door.offsetMm + door.widthMm + COP_DOOR_GAP_MM;
  const candidates: CopPlacement[] = [];
  const roomAfter = length - after;
  const roomBefore = door.offsetMm - COP_DOOR_GAP_MM;
  const afterFirst = roomAfter >= roomBefore;
  const beside = [
    { wall, offsetMm: after },
    { wall, offsetMm: before },
  ];
  candidates.push(...(afterFirst ? beside : beside.reverse()));
  // Door wall full: the side wall, at the corner next to the door, on the side
  // the door is closer to. Only then anywhere else.
  for (const side of sideWallsByDoor(door, length)) {
    candidates.push({ wall: side, offsetMm: cornerOffset(side, wall, d) });
  }
  for (const side of COP_WALLS) {
    if (side === wall) continue;
    const sideLength = wallLength(side, d);
    candidates.push({ wall: side, offsetMm: 0 }, { wall: side, offsetMm: sideLength - COP_WIDTH_MM });
  }

  return (
    candidates
      .map((c) => ({ ...c, offsetMm: Math.round(c.offsetMm) }))
      .find((c) => !copPlacementProblem(c, doors, d)) ?? null
  );
}

/**
 * The two walls that meet the door's wall, nearest side first. A wall's start
 * corner is its left end (FRONT/BACK) or its back end (LEFT/RIGHT).
 */
function sideWallsByDoor(door: Door, length: number): CopWall[] {
  const acrossWidth = door.wall === 'FRONT' || door.wall === 'BACK';
  const [startSide, endSide]: CopWall[] = acrossWidth ? ['LEFT', 'RIGHT'] : ['BACK', 'FRONT'];
  return door.offsetMm + door.widthMm / 2 < length / 2 ? [startSide, endSide] : [endSide, startSide];
}

/** Offset on `side` that puts the panel in the corner it shares with `doorWall`. */
function cornerOffset(side: CopWall, doorWall: CopWall, d: Dims): number {
  // FRONT and RIGHT are the far ends of the walls that meet them.
  const atEnd = doorWall === 'FRONT' || doorWall === 'RIGHT';
  return atEnd ? wallLength(side, d) - COP_WIDTH_MM - COP_CORNER_MM : COP_CORNER_MM;
}
