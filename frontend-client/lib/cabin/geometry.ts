/**
 * Pure geometry for the 2D cabin configurator. No React, no DOM.
 *
 * Coordinate model (plan / top view):
 *   - Width (W) runs along X (horizontal), Depth (D) along Y (vertical).
 *   - FRONT wall = bottom edge, BACK = top edge, LEFT = left edge, RIGHT = right edge.
 *   - A door's offsetMm is measured from the wall's "start corner" along the wall:
 *       FRONT/BACK: left → right (start = left corner), length = W
 *       LEFT/RIGHT: top → bottom (start = top corner),  length = D
 *
 * Elevation (front view) shows only FRONT-wall doors: x in [offset, offset+width].
 *
 * All of this is deterministic and unit-testable.
 */

import type { ElevatorType } from './types';

export type WallId = 'FRONT' | 'BACK' | 'LEFT' | 'RIGHT';

/** Door leaf mechanism. Mirrors backend/src/cabin/elevator-types.ts. */
export type DoorOpening = 'CENTER' | 'SIDE_2' | 'SIDE_3' | 'VERTICAL_BIPARTING' | 'SWING';

/**
 * Whether the car itself carries door leaves. A home lift's car has its own
 * door (swing or sliding) that we build. Passenger, bed and freight cars have
 * an opening only — jamb frame and sill — and the sliding leaves belong to the
 * landing door on each floor, so the 3D view, the plan and every drawing show
 * the opening without leaves. The door's `opening` stays in the data as the
 * landing-door type. Unknown/omitted type reads as PASSENGER.
 */
export function cabinCarriesDoorLeaves(type: ElevatorType | null | undefined): boolean {
  return type === 'HOME';
}

export interface Dimensions {
  widthMm: number;
  depthMm: number;
  heightMm: number;
}

export interface DoorPlacement {
  id: string;
  wall: WallId;
  offsetMm: number; // distance from wall start corner to door leading edge
  widthMm: number;
  heightMm?: number;
  doorStyleId?: string;
  opening?: DoorOpening;
}

export interface Scale {
  scale: number; // px per mm
  ox: number; // px x of drawn rect top-left
  oy: number; // px y of drawn rect top-left
  w: number; // drawn rect width px
  h: number; // drawn rect height px
}

/** Fit a real W×H (mm) box into a viewport (px), centered, leaving a margin for labels. */
export function fitScale(
  realWmm: number,
  realHmm: number,
  viewW: number,
  viewH: number,
  marginPx: number,
): Scale {
  const availW = Math.max(1, viewW - marginPx * 2);
  const availH = Math.max(1, viewH - marginPx * 2);
  const scale = Math.min(availW / realWmm, availH / realHmm);
  const w = realWmm * scale;
  const h = realHmm * scale;
  const ox = (viewW - w) / 2;
  const oy = (viewH - h) / 2;
  return { scale, ox, oy, w, h };
}

export function wallLengthMm(wall: WallId, d: Dimensions): number {
  return wall === 'FRONT' || wall === 'BACK' ? d.widthMm : d.depthMm;
}

/** Keep a door fully on its wall: 0 <= offset <= wallLength - doorWidth. */
export function clampDoorOffset(offsetMm: number, wallLengthMm: number, doorWidthMm: number): number {
  const max = Math.max(0, wallLengthMm - doorWidthMm);
  return Math.min(Math.max(0, offsetMm), max);
}

/** Narrowest opening the configurator will draw or send. */
export const MIN_DOOR_WIDTH_MM = 400;
/** Wall left between two openings on the same wall, so a frame fits between them. */
export const DOOR_GAP_MM = 100;

export const WALLS: WallId[] = ['FRONT', 'BACK', 'LEFT', 'RIGHT'];

/** Free stretches of a wall, [start, end] in mm, around the other doors on it. */
export function freeSpans(
  wall: WallId,
  doors: DoorPlacement[],
  d: Dimensions,
  excludeId?: string,
): Array<[number, number]> {
  const length = wallLengthMm(wall, d);
  const taken = doors
    .filter((door) => door.wall === wall && door.id !== excludeId)
    .map((door) => [door.offsetMm, door.offsetMm + door.widthMm] as const)
    .sort((a, b) => a[0] - b[0]);
  // A door may sit flush with a corner, but keeps a gap from its neighbours.
  const spans: Array<[number, number]> = [];
  let cursor = 0;
  for (const [start, end] of taken) {
    if (start - DOOR_GAP_MM > cursor) spans.push([cursor, start - DOOR_GAP_MM]);
    cursor = Math.max(cursor, end + DOOR_GAP_MM);
  }
  if (length > cursor) spans.push([cursor, length]);
  return spans;
}

/**
 * Where a door of `widthMm` can go on `wall`, as close as possible to being
 * centred on `centerMm`. Shrinks the door to the widest free span when it does
 * not fit anywhere at full width; null when the wall has no room at all.
 */
export function findDoorSlot(
  wall: WallId,
  centerMm: number,
  widthMm: number,
  doors: DoorPlacement[],
  d: Dimensions,
  excludeId?: string,
): { offsetMm: number; widthMm: number } | null {
  const spans = freeSpans(wall, doors, d, excludeId);
  const widest = Math.max(0, ...spans.map(([s, e]) => e - s));
  const width = Math.min(widthMm, widest);
  if (width < MIN_DOOR_WIDTH_MM) return null;
  let best: { offsetMm: number; widthMm: number } | null = null;
  let bestDistance = Infinity;
  for (const [start, end] of spans) {
    if (end - start < width) continue;
    const offset = Math.min(Math.max(centerMm - width / 2, start), end - width);
    const distance = Math.abs(offset + width / 2 - centerMm);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = { offsetMm: Math.round(offset), widthMm: Math.round(width) };
    }
  }
  return best;
}

/** The free span a door currently occupies — its drag and resize limits. */
export function doorRange(door: DoorPlacement, doors: DoorPlacement[], d: Dimensions): [number, number] {
  const spans = freeSpans(door.wall, doors, d, door.id);
  const centre = door.offsetMm + door.widthMm / 2;
  return (
    spans.find(([s, e]) => centre >= s && centre <= e) ??
    spans.reduce<[number, number]>(
      (nearest, span) => {
        const gap = (x: [number, number]) => Math.min(Math.abs(x[0] - centre), Math.abs(x[1] - centre));
        return gap(span) < gap(nearest) ? span : nearest;
      },
      spans[0] ?? [0, wallLengthMm(door.wall, d)],
    )
  );
}

/**
 * Re-seat every door after the cabin or a door changed: each keeps its wall and
 * order, shrinks to fit, and is pushed along so no two openings overlap. Doors
 * that no longer fit on their wall at the minimum width are dropped.
 */
export function fitDoors(doors: DoorPlacement[], d: Dimensions): DoorPlacement[] {
  const result: DoorPlacement[] = [];
  for (const wall of WALLS) {
    const length = wallLengthMm(wall, d);
    const onWall = doors.filter((door) => door.wall === wall).sort((a, b) => a.offsetMm - b.offsetMm);
    let cursor = 0;
    onWall.forEach((door, index) => {
      const after = onWall.length - index - 1;
      const room = length - cursor - after * (MIN_DOOR_WIDTH_MM + DOOR_GAP_MM);
      const widthMm = Math.round(Math.min(door.widthMm, room));
      if (widthMm < MIN_DOOR_WIDTH_MM) return;
      const offsetMm = Math.round(
        Math.min(Math.max(door.offsetMm, cursor), length - after * (MIN_DOOR_WIDTH_MM + DOOR_GAP_MM) - widthMm),
      );
      result.push({
        ...door,
        widthMm,
        offsetMm,
        heightMm: Math.min(door.heightMm ?? Math.round(d.heightMm * 0.9), d.heightMm),
      });
      cursor = offsetMm + widthMm + DOOR_GAP_MM;
    });
  }
  // Keep the customer's numbering: the order they added doors in.
  const order = new Map(doors.map((door, i) => [door.id, i]));
  return result.sort((a, b) => order.get(a.id)! - order.get(b.id)!);
}

/** Endpoints (px) of a door opening drawn along its wall in the plan view. */
export function doorSegmentPlan(
  door: DoorPlacement,
  d: Dimensions,
  g: Scale,
): { x1: number; y1: number; x2: number; y2: number } {
  const off = clampDoorOffset(door.offsetMm, wallLengthMm(door.wall, d), door.widthMm) * g.scale;
  const wpx = door.widthMm * g.scale;
  switch (door.wall) {
    case 'FRONT': // bottom edge
      return { x1: g.ox + off, y1: g.oy + g.h, x2: g.ox + off + wpx, y2: g.oy + g.h };
    case 'BACK': // top edge
      return { x1: g.ox + off, y1: g.oy, x2: g.ox + off + wpx, y2: g.oy };
    case 'LEFT': // left edge (top → bottom)
      return { x1: g.ox, y1: g.oy + off, x2: g.ox, y2: g.oy + off + wpx };
    case 'RIGHT': // right edge
      return { x1: g.ox + g.w, y1: g.oy + off, x2: g.ox + g.w, y2: g.oy + off + wpx };
  }
}

/** Convert a pointer position (px, in svg user space) to an offset (mm) along a wall. */
export function pointerToOffsetMm(wall: WallId, px: number, py: number, g: Scale): number {
  if (wall === 'FRONT' || wall === 'BACK') {
    return (px - g.ox) / g.scale;
  }
  return (py - g.oy) / g.scale;
}

/** Which wall is nearest to a pointer inside/near the plan rectangle (for click-to-place). */
export function nearestWall(px: number, py: number, g: Scale): WallId {
  const dLeft = Math.abs(px - g.ox);
  const dRight = Math.abs(px - (g.ox + g.w));
  const dTop = Math.abs(py - g.oy);
  const dBottom = Math.abs(py - (g.oy + g.h));
  const min = Math.min(dLeft, dRight, dTop, dBottom);
  if (min === dBottom) return 'FRONT';
  if (min === dTop) return 'BACK';
  if (min === dLeft) return 'LEFT';
  return 'RIGHT';
}

/** Front-wall door rectangle (mm) for the elevation view; null if not on FRONT. */
export function doorElevationRect(
  door: DoorPlacement,
  d: Dimensions,
): { xMm: number; widthMm: number; heightMm: number } | null {
  if (door.wall !== 'FRONT') return null;
  const offset = clampDoorOffset(door.offsetMm, d.widthMm, door.widthMm);
  const heightMm = Math.min(door.heightMm ?? d.heightMm * 0.9, d.heightMm);
  return { xMm: offset, widthMm: door.widthMm, heightMm };
}

/* ------------------------------------------------------------ control panel */

/**
 * The car operating panel (COP): the button panel inside the cabin. The cabin
 * factory supplies it and cuts its opening in a wall panel, so the design says
 * where. Same convention as a door — offsetMm from the wall's start corner to
 * the panel's leading edge. Mirrors backend/src/cabin/cop-placement.ts, which
 * refuses any spot these helpers would not offer.
 */
export interface CopPlacement {
  wall: WallId;
  offsetMm: number;
}

/** Width of the panel's wall opening. */
export const COP_WIDTH_MM = 300;
/** Wall left between the panel and a cabin corner when it goes on a side wall. */
export const COP_CORNER_MM = 50;

/** Stretches of a wall the panel can slide along, clear of every door and its frame gap. */
export function copSpans(wall: WallId, doors: DoorPlacement[], d: Dimensions): Array<[number, number]> {
  return freeSpans(wall, doors, d).filter(([s, e]) => e - s >= COP_WIDTH_MM);
}

/** Whether `wall` has room for the panel at all. */
export function copFitsOn(wall: WallId, doors: DoorPlacement[], d: Dimensions): boolean {
  return copSpans(wall, doors, d).length > 0;
}

/** The span the panel slides within — its slider limits. */
export function copRange(cop: CopPlacement, doors: DoorPlacement[], d: Dimensions): [number, number] | null {
  const spans = copSpans(cop.wall, doors, d);
  if (!spans.length) return null;
  const centre = cop.offsetMm + COP_WIDTH_MM / 2;
  const distance = ([s, e]: [number, number]) => (centre < s ? s - centre : centre > e ? centre - e : 0);
  return spans.reduce((best, span) => (distance(span) < distance(best) ? span : best));
}

/** Closest buildable spot to `centerMm` on `wall`, or null when the wall is full. */
export function copSlot(wall: WallId, centerMm: number, doors: DoorPlacement[], d: Dimensions): CopPlacement | null {
  const range = copRange({ wall, offsetMm: centerMm - COP_WIDTH_MM / 2 }, doors, d);
  if (!range) return null;
  const offset = Math.min(Math.max(centerMm - COP_WIDTH_MM / 2, range[0]), range[1] - COP_WIDTH_MM);
  return { wall, offsetMm: Math.round(offset) };
}

/**
 * The usual spot: beside the first door on its own wall, on the side with more
 * room; otherwise at the end of another wall. Null only when there is no door.
 */
export function defaultCopPlacement(doors: DoorPlacement[], d: Dimensions): CopPlacement | null {
  const door = doors[0];
  if (!door) return null;
  const length = wallLengthMm(door.wall, d);
  const after = door.offsetMm + door.widthMm + DOOR_GAP_MM;
  const before = door.offsetMm - DOOR_GAP_MM - COP_WIDTH_MM;
  const beside: CopPlacement[] = [
    { wall: door.wall, offsetMm: after },
    { wall: door.wall, offsetMm: before },
  ];
  if (length - after < door.offsetMm - DOOR_GAP_MM) beside.reverse();
  // Door wall full: the side wall, at the corner next to the door, on the side
  // the door is closer to (mirrors the backend default).
  const acrossWidth = door.wall === "FRONT" || door.wall === "BACK";
  const sides: WallId[] = acrossWidth ? ["LEFT", "RIGHT"] : ["BACK", "FRONT"];
  if (door.offsetMm + door.widthMm / 2 >= length / 2) sides.reverse();
  const atEnd = door.wall === "FRONT" || door.wall === "RIGHT";
  const corner = sides.map((w) => ({
    wall: w,
    offsetMm: atEnd ? wallLengthMm(w, d) - COP_WIDTH_MM - COP_CORNER_MM : COP_CORNER_MM,
  }));
  const candidates = [
    ...beside,
    ...corner,
    ...WALLS.filter((w) => w !== door.wall).flatMap((w) => [
      { wall: w, offsetMm: 0 },
      { wall: w, offsetMm: wallLengthMm(w, d) - COP_WIDTH_MM },
    ]),
  ];
  return (
    candidates
      .map((c) => ({ ...c, offsetMm: Math.round(c.offsetMm) }))
      .find((c) => {
        const range = copRange(c, doors, d);
        return !!range && c.offsetMm >= range[0] && c.offsetMm + COP_WIDTH_MM <= range[1];
      }) ?? null
  );
}

/**
 * Keep the panel buildable after the cabin or its doors changed: it stays on its
 * wall, nudged clear of any door; when its wall has no room left it goes back
 * to the usual spot by the door.
 */
export function fitCop(cop: CopPlacement | null, doors: DoorPlacement[], d: Dimensions): CopPlacement | null {
  if (!cop) return defaultCopPlacement(doors, d);
  return copSlot(cop.wall, cop.offsetMm + COP_WIDTH_MM / 2, doors, d) ?? defaultCopPlacement(doors, d);
}
