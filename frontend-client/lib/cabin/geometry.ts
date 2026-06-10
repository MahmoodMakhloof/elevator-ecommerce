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

export type WallId = 'FRONT' | 'BACK' | 'LEFT' | 'RIGHT';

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
