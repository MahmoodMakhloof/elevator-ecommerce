/**
 * Pure 2D CAD drawings of a cabin design. No React, no DOM.
 *
 * One set of primitives (`Prim`) feeds every 2D output: the on-screen
 * Front/Side views (CabinDrawing), thumbnails, the PDF spec sheet and the DXF
 * export. Keep it free of UI concerns — colours are chosen per `Layer` by the
 * renderer, never here.
 *
 * Units and axes (CAD convention):
 *   - millimetres, y points UP, angles in degrees measured counter-clockwise
 *     from +x.
 *   - planSheet / elevationSheet: the origin is the cabin's inside bottom-left
 *     corner, so every coordinate is a real position on the cabin (a FRONT
 *     door at offset 150 starts at x = 150). Walls and dimensions therefore
 *     sit at negative coordinates too; `sheetBounds()` gives the extents.
 *   - combinedSheet: shifted so its extents start exactly at (0, 0).
 *   - `width` / `height` of every sheet are the size of its extents.
 *
 * Wall conventions match geometry.ts. In the plan (y-up):
 *   FRONT = bottom edge, offsets left → right   (start corner = bottom-left)
 *   BACK  = top edge,    offsets left → right   (start corner = top-left)
 *   LEFT  = left edge,   offsets top → bottom   (start corner = top-left)
 *   RIGHT = right edge,  offsets top → bottom   (start corner = top-right)
 * The interactive plan (CabinPlanView) draws the same thing with y flipped.
 *
 * Elevations are seen from outside the cabin:
 *   FRONT: x = offset along the front wall (left → right), y = height.
 *   LEFT:  standing to the left of the cabin looking in, the back is on your
 *          left, so x = offset along the left wall (back → front), y = height.
 */

import {
  cabinCarriesDoorLeaves,
  clampDoorOffset,
  wallLengthMm,
  type CopPlacement,
  type Dimensions,
  type DoorOpening,
  type DoorPlacement,
  type WallId,
} from "./geometry";
import type { ElevatorType } from "./types";
import { wallTreatment, type CabinLayout } from "./layout";
import {
  featurePanelsOf,
  handrailSegments,
  LANDING_FRAME_MM,
  leavesOf,
  mirrorsOf,
  panelBand,
  seamOffsets,
  type MirrorStyle,
} from "./layout-pro";

/* ------------------------------------------------------------------ types */

export type Layer = "CABIN" | "DOORS" | "COP" | "FIXTURES" | "DIMS" | "TEXT";

/**
 * A drawing primitive. `ref` optionally tags the prims that belong to one
 * object (a door id) so a renderer can highlight it; exporters ignore it.
 */
export type Prim = (
  | { t: "line"; x1: number; y1: number; x2: number; y2: number; layer: Layer; dash?: boolean }
  | { t: "rect"; x: number; y: number; w: number; h: number; layer: Layer; fill?: string }
  /** Arc swept counter-clockwise from a0 to a1 (degrees, y-up, both in [0, 360)). */
  | { t: "arc"; cx: number; cy: number; r: number; a0: number; a1: number; layer: Layer }
  /** (x, y) is the baseline anchor point; `size` is the cap height in mm; `rotate` is CCW degrees. */
  | {
      t: "text";
      x: number;
      y: number;
      text: string;
      size: number;
      layer: Layer;
      anchor?: "start" | "middle" | "end";
      rotate?: number;
    }
) & { ref?: string };

/** mm, y-up (CAD convention). See the header for where the origin sits. */
export interface Sheet {
  title: string;
  width: number;
  height: number;
  prims: Prim[];
}

export interface DrawingInput {
  /** Decides whether door leaves are drawn: only a HOME car carries its own (see cabinCarriesDoorLeaves). */
  elevatorType: ElevatorType;
  dimensions: Dimensions;
  doors: DoorPlacement[];
  cop: CopPlacement | null;
  copWidthMm: number;
  /**
   * Handrails, mirror, feature panel and skirting to draw (the placement in
   * force, with fixtures the design does not include already left out).
   */
  layout?: CabinLayout | null;
}

/* -------------------------------------------------------------- constants */

/** Wall thickness drawn in the plan (double line). */
export const WALL_MM = 40;
/** Door leaves sit this far inside the wall's inner face. */
const LEAF_INSET_MM = 30;
/** Spacing between telescopic leaf tracks. */
const LEAF_TRACK_MM = 20;
/** Height band of the car operating panel in elevation. */
export const COP_BOTTOM_MM = 1100;
export const COP_TOP_MM = 1400;
/** Depth of the COP plate marked on the plan. */
const COP_PLAN_DEPTH_MM = 25;

const DIM_TEXT_MM = 60;
const TITLE_TEXT_MM = 90;
const CAPTION_TEXT_MM = 70;
const TICK_HALF_MM = 25;
const EXT_GAP_MM = 10; // gap between the object and an extension line
const EXT_OVER_MM = 30; // extension line runs past the dim line
const LABEL_GAP_MM = 15; // dim line → label

/** Door dimensions sit this far outside the wall; overall dimensions twice that. */
const DOOR_DIM_MM = 250;
const OVERALL_DIM_MM = 500;

/** Gap between drawings on the combined sheet. */
export const SHEET_GAP_MM = 600;

/* --------------------------------------------------------------- vectors */

type V = [number, number];
const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1]];
const mul = (a: V, k: number): V => [a[0] * k, a[1] * k];
const ccw = (a: V): V => [-a[1], a[0]];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1];
const norm360 = (deg: number) => ((Math.round(deg * 1e6) / 1e6) % 360 + 360) % 360;
const angleOf = (v: V) => norm360((Math.atan2(v[1], v[0]) * 180) / Math.PI);
const line = (a: V, b: V, layer: Layer, extra: Partial<{ dash: boolean; ref: string }> = {}): Prim => ({
  t: "line",
  x1: a[0],
  y1: a[1],
  x2: b[0],
  y2: b[1],
  layer,
  ...extra,
});
/** Axis-aligned rect through two opposite corners. */
const rectFrom = (a: V, b: V, layer: Layer): Prim => ({
  t: "rect",
  x: Math.min(a[0], b[0]),
  y: Math.min(a[1], b[1]),
  w: Math.abs(b[0] - a[0]),
  h: Math.abs(b[1] - a[1]),
  layer,
});

/* ------------------------------------------------------------ wall frame */

/**
 * A wall as a local frame on the plan: `at(s, t)` is the point `s` mm along the
 * wall from its start corner and `t` mm into the cabin (negative = into the
 * wall / outside). Matches geometry.ts's start-corner conventions.
 */
interface WallFrame {
  origin: V;
  along: V;
  inward: V;
  at: (s: number, t: number) => V;
}

export function wallFrame(wall: WallId, d: Dimensions): WallFrame {
  const W = d.widthMm;
  const D = d.depthMm;
  const f = {
    FRONT: { origin: [0, 0], along: [1, 0], inward: [0, 1] },
    BACK: { origin: [0, D], along: [1, 0], inward: [0, -1] },
    LEFT: { origin: [0, D], along: [0, -1], inward: [1, 0] },
    RIGHT: { origin: [W, D], along: [0, -1], inward: [-1, 0] },
  }[wall] as { origin: V; along: V; inward: V };
  return { ...f, at: (s, t) => add(add(f.origin, mul(f.along, s)), mul(f.inward, t)) };
}

/** Signed dimLine offset that pushes a dimension along this wall `dist` mm outside the cabin. */
const outward = (f: WallFrame, dist: number) => -dist * dot(ccw(f.along), f.inward);

/* ------------------------------------------------------------ dimensions */

/**
 * A linear dimension between (x1, y1) and (x2, y2): two extension lines, the
 * dimension line `offset` mm away (positive = to the left of the direction
 * P1 → P2, i.e. its counter-clockwise normal), 45° ticks at both ends and a
 * centred label on the far side of the dimension line, always readable
 * (never upside down).
 */
export function dimLine(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  offset: number,
  label: string,
  layer: Layer = "DIMS",
): Prim[] {
  const p1: V = [x1, y1];
  const p2: V = [x2, y2];
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len === 0) return [];
  const dir: V = [(x2 - x1) / len, (y2 - y1) / len];
  const n = ccw(dir);
  const side = offset >= 0 ? 1 : -1;
  const e1 = add(p1, mul(n, offset));
  const e2 = add(p2, mul(n, offset));
  const prims: Prim[] = [];

  // Extension lines: from just off the object to just past the dim line.
  const gap = Math.min(EXT_GAP_MM, Math.abs(offset));
  for (const [p, e] of [
    [p1, e1],
    [p2, e2],
  ] as Array<[V, V]>) {
    prims.push(line(add(p, mul(n, side * gap)), add(e, mul(n, side * EXT_OVER_MM)), layer));
  }
  prims.push(line(e1, e2, layer));
  // 45° architectural ticks.
  const tick = mul(add(dir, n), TICK_HALF_MM / Math.SQRT2);
  for (const e of [e1, e2]) prims.push(line(add(e, mul(tick, -1)), add(e, tick), layer));

  // Label: readable direction (text never points left / reads downward).
  let readable = dir;
  let rotate = angleOf(dir);
  if (rotate > 90 && rotate <= 270) {
    readable = mul(dir, -1);
    rotate = norm360(rotate + 180);
  }
  const up = ccw(readable);
  const away = mul(n, side);
  // Text grows "up" from its baseline: when up points away from the object,
  // the baseline sits just past the dim line; otherwise one text height further.
  const clearance = dot(up, away) > 0 ? LABEL_GAP_MM : LABEL_GAP_MM + DIM_TEXT_MM;
  const mid = mul(add(e1, e2), 0.5);
  const at = add(mid, mul(away, clearance));
  prims.push({
    t: "text",
    x: round(at[0]),
    y: round(at[1]),
    text: label,
    size: DIM_TEXT_MM,
    layer,
    anchor: "middle",
    ...(rotate ? { rotate } : {}),
  });
  return prims;
}

const round = (v: number) => Math.round(v * 1000) / 1000;
const mm = (v: number) => String(Math.round(v));

/* ------------------------------------------------------------- door plan */

/** A door as drawn: offset clamped onto its wall, opening defaulting to CENTER. */
function seat(door: DoorPlacement, d: Dimensions) {
  const a = clampDoorOffset(door.offsetMm, wallLengthMm(door.wall, d), door.widthMm);
  return { a, b: a + door.widthMm, w: door.widthMm, opening: (door.opening ?? "CENTER") as DoorOpening };
}

/**
 * The leaf symbol of one door in the plan (DOORS layer, tagged with the door
 * id), in plan mm with the cabin origin — the same prims the interactive plan
 * draws after mapping them to its px space.
 *
 *   CENTER              two leaves, one from each jamb, meeting at the centre
 *   SIDE_2 / SIDE_3     2 / 3 telescopic leaves on stepped tracks, one side
 *   VERTICAL_BIPARTING  a dashed line across the opening (leaves move up/down)
 *   SWING               a leaf standing open at 90° from the hinge jamb plus
 *                       its swing arc (radius = door width)
 */
export function doorSymbol(door: DoorPlacement, d: Dimensions): Prim[] {
  const f = wallFrame(door.wall, d);
  const { a, b, w, opening } = seat(door, d);
  const tag = { ref: door.id };
  const t = LEAF_INSET_MM;
  switch (opening) {
    case "SIDE_2":
    case "SIDE_3": {
      const n = opening === "SIDE_2" ? 2 : 3;
      return Array.from({ length: n }, (_, i) =>
        line(f.at(a + (i * w) / n, t + i * LEAF_TRACK_MM), f.at(a + ((i + 1) * w) / n, t + i * LEAF_TRACK_MM), "DOORS", tag),
      );
    }
    case "VERTICAL_BIPARTING":
      return [line(f.at(a, t), f.at(b, t), "DOORS", { ...tag, dash: true })];
    case "SWING": {
      // Hinge at the leading jamb; the leaf stands open into the cabin.
      const hinge = f.at(a, 0);
      const closedDir = angleOf(f.along);
      const openDir = angleOf(f.inward);
      // Sweep CCW through the 90° between the closed and open positions.
      const turnsCcw = dot(ccw(f.along), f.inward) > 0;
      const [a0, a1] = turnsCcw ? [closedDir, openDir] : [openDir, closedDir];
      return [
        line(hinge, f.at(a, w), "DOORS", tag),
        { t: "arc", cx: hinge[0], cy: hinge[1], r: w, a0, a1, layer: "DOORS", ...tag },
      ];
    }
    case "CENTER":
    default: {
      const mid = (a + b) / 2;
      return [line(f.at(a, t), f.at(mid, t), "DOORS", tag), line(f.at(b, t), f.at(mid, t), "DOORS", tag)];
    }
  }
}

/* ------------------------------------------------------------------ plan */

/** Subtract the door intervals from [from, to]. */
function cut(from: number, to: number, holes: Array<[number, number]>): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  let cursor = from;
  for (const [s, e] of [...holes].sort((x, y) => x[0] - y[0])) {
    if (s > cursor) out.push([cursor, Math.min(s, to)]);
    cursor = Math.max(cursor, e);
  }
  if (cursor < to) out.push([cursor, to]);
  return out;
}

/**
 * Top view: 40 mm walls as a double line with a gap per door opening (jambs
 * close the wall ends), leaf symbols per opening type when the car carries
 * its own leaves (HOME; other types show the opening only), the COP plate on the
 * inside face of its wall, overall width/depth and each door's width and
 * offset from its wall's start corner.
 */
export function planSheet(i: DrawingInput): Sheet {
  const d = i.dimensions;
  const prims: Prim[] = [];

  for (const wall of ["FRONT", "BACK", "LEFT", "RIGHT"] as WallId[]) {
    const f = wallFrame(wall, d);
    const L = wallLengthMm(wall, d);
    const holes = i.doors.filter((door) => door.wall === wall).map((door) => {
      const { a, b } = seat(door, d);
      return [a, b] as [number, number];
    });
    // Inner face 0..L, outer face runs past both corners to close the frame.
    for (const [s, e] of cut(0, L, holes)) prims.push(line(f.at(s, 0), f.at(e, 0), "CABIN"));
    for (const [s, e] of cut(-WALL_MM, L + WALL_MM, holes)) prims.push(line(f.at(s, -WALL_MM), f.at(e, -WALL_MM), "CABIN"));
    for (const [s, e] of holes) {
      prims.push(line(f.at(s, -WALL_MM), f.at(s, 0), "CABIN"), line(f.at(e, -WALL_MM), f.at(e, 0), "CABIN"));
    }
  }

  const leaves = cabinCarriesDoorLeaves(i.elevatorType);
  for (const door of i.doors) {
    if (leaves) prims.push(...doorSymbol(door, d));
    const f = wallFrame(door.wall, d);
    const { a, b, w } = seat(door, d);
    const off = outward(f, DOOR_DIM_MM);
    const [p, q] = [f.at(a, -WALL_MM), f.at(b, -WALL_MM)];
    prims.push(...dimLine(p[0], p[1], q[0], q[1], off, mm(w)));
    if (a > 0) {
      const s = f.at(0, -WALL_MM);
      prims.push(...dimLine(s[0], s[1], p[0], p[1], off, mm(a)));
    }
  }

  if (i.cop) {
    const f = wallFrame(i.cop.wall, d);
    const s = clampDoorOffset(i.cop.offsetMm, wallLengthMm(i.cop.wall, d), i.copWidthMm);
    prims.push(rectFrom(f.at(s, 0), f.at(s + i.copWidthMm, COP_PLAN_DEPTH_MM), "COP"));
  }

  if (i.layout) prims.push(...planFixtures(i, i.layout));

  // Overall sizes, outside the FRONT (width) and RIGHT (depth) walls.
  const front = wallFrame("FRONT", d);
  const right = wallFrame("RIGHT", d);
  const [f0, f1] = [front.at(0, -WALL_MM), front.at(d.widthMm, -WALL_MM)];
  const [r0, r1] = [right.at(0, -WALL_MM), right.at(d.depthMm, -WALL_MM)];
  prims.push(...dimLine(f0[0], f0[1], f1[0], f1[1], outward(front, OVERALL_DIM_MM), mm(d.widthMm)));
  prims.push(...dimLine(r0[0], r0[1], r1[0], r1[1], outward(right, OVERALL_DIM_MM), mm(d.depthMm)));

  return withExtents("Plan", prims);
}

/* ------------------------------------------------------------- elevation */

/** Leaf seams of a door seen in elevation, inside its rect [x, x+w] × [0, h]. */
function elevationSeams(x: number, w: number, h: number, opening: DoorOpening, ref: string): Prim[] {
  const tag = { ref };
  switch (opening) {
    case "SIDE_2":
    case "SIDE_3": {
      const n = opening === "SIDE_2" ? 2 : 3;
      return Array.from({ length: n - 1 }, (_, k) => line([x + ((k + 1) * w) / n, 0], [x + ((k + 1) * w) / n, h], "DOORS", tag));
    }
    case "VERTICAL_BIPARTING":
      return [line([x, h / 2], [x + w, h / 2], "DOORS", tag)];
    case "SWING":
      // Swing triangle: apex on the hinge side (the leading jamb, as in the plan).
      return [
        line([x + w, 0], [x, h / 2], "DOORS", { ...tag, dash: true }),
        line([x + w, h], [x, h / 2], "DOORS", { ...tag, dash: true }),
      ];
    case "CENTER":
    default:
      return [line([x + w / 2, 0], [x + w / 2, h], "DOORS", tag)];
  }
}

/**
 * Front (W × H) or left side (D × H) elevation seen from outside: the cabin
 * outline, the openings on that wall (with their leaf seams when the car
 * carries its own leaves — HOME only), the COP when it is
 * on that wall (copWidthMm wide, 1100 → 1400 mm), overall width/height and each
 * door's width and height.
 */
export function elevationSheet(i: DrawingInput, wall: "FRONT" | "LEFT"): Sheet {
  const d = i.dimensions;
  const L = wallLengthMm(wall, d);
  const H = d.heightMm;
  const prims: Prim[] = [rectFrom([0, 0], [L, H], "CABIN")];
  const leaves = cabinCarriesDoorLeaves(i.elevatorType);

  i.doors
    .filter((door) => door.wall === wall)
    .forEach((door, k) => {
      const { a, w, opening } = seat(door, d);
      const h = Math.min(door.heightMm ?? Math.round(H * 0.9), H);
      prims.push({ ...rectFrom([a, 0], [a + w, h], "DOORS"), ref: door.id });
      if (leaves) prims.push(...elevationSeams(a, w, h, opening, door.id));
      // Width under the cabin, height stacked out to the left of it.
      prims.push(...dimLine(a, 0, a + w, 0, -DOOR_DIM_MM, mm(w)));
      prims.push(...dimLine(a, 0, a, h, a + DOOR_DIM_MM + k * 150, mm(h)));
    });

  if (i.cop && i.cop.wall === wall) {
    const s = clampDoorOffset(i.cop.offsetMm, L, i.copWidthMm);
    prims.push(rectFrom([s, COP_BOTTOM_MM], [s + i.copWidthMm, COP_TOP_MM], "COP"));
  }

  if (i.layout) prims.push(...elevationFixtures(i, i.layout, wall));

  prims.push(...dimLine(0, 0, L, 0, -OVERALL_DIM_MM, mm(L)));
  prims.push(...dimLine(L, 0, L, H, -OVERALL_DIM_MM, mm(H)));

  return withExtents(wall === "FRONT" ? "Front elevation" : "Side elevation (left)", prims);
}

/* -------------------------------------------------------------- fixtures */

/** Handrail runs on a wall (wrapped into the corners when chosen), from the same rules the 3D view uses. */
function railRuns(i: DrawingInput, layout: CabinLayout, wall: WallId): Array<[number, number]> {
  return handrailSegments(wall, layout, {
    dimensions: i.dimensions,
    doors: i.doors,
    cop: i.cop,
    hasMirror: true,
    hasHandrail: true,
  });
}

/** Size of the "GLASS" note on a glazed wall. */
const GLASS_TEXT_MM = 60;

/**
 * Seen from above: rails as a line 60 mm in from the wall, mirror and feature
 * panel as thin bands on it, and a panoramic glass wall as the glazing line
 * (a third line down the middle of the wall) with a GLASS note outside it.
 */
function planFixtures(i: DrawingInput, layout: CabinLayout): Prim[] {
  const d = i.dimensions;
  const out: Prim[] = [];
  for (const wall of ["FRONT", "BACK", "LEFT", "RIGHT"] as WallId[]) {
    if (!wallTreatment(layout, wall).glass) continue;
    const f = wallFrame(wall, d);
    const L = wallLengthMm(wall, d);
    out.push(line(f.at(0, -WALL_MM / 2), f.at(L, -WALL_MM / 2), "FIXTURES", { ref: `glass:${wall}` }));
    const at = f.at(L / 2, -WALL_MM - 120);
    const rotate = wall === "LEFT" || wall === "RIGHT" ? 90 : 0;
    out.push({ t: "text", x: round(at[0]), y: round(at[1]), text: "GLASS", size: GLASS_TEXT_MM, layer: "TEXT", anchor: "middle", ...(rotate ? { rotate } : {}), ref: `glass:${wall}` });
  }
  for (const wall of layout.handrail.walls) {
    const f = wallFrame(wall, d);
    for (const [a, b] of railRuns(i, layout, wall)) out.push(line(f.at(a, 60), f.at(b, 60), "FIXTURES"));
  }
  const band = (p: { wall: WallId; offsetMm: number; widthMm: number }, depth: number) => {
    const f = wallFrame(p.wall, d);
    out.push(rectFrom(f.at(p.offsetMm, 0), f.at(p.offsetMm + p.widthMm, depth), "FIXTURES"));
  };
  for (const p of featurePanelsOf(layout)) band(p, 20);
  for (const m of mirrorsOf(layout)) band(m, 10);
  // v2: the floor's inlay border, and a runner's two edges.
  const f = layout.floor;
  if (f && f.borderMm > 0) {
    const b = f.borderMm;
    const c: V[] = [[b, b], [d.widthMm - b, b], [d.widthMm - b, d.depthMm - b], [b, d.depthMm - b]];
    c.forEach((pt, k) => out.push(line(pt, c[(k + 1) % 4], "FIXTURES", { dash: true, ref: "floor-border" })));
  }
  if (f?.pattern === "RUNNER") {
    const b = f.borderMm;
    const half = Math.min(Math.max((d.widthMm - 2 * b) / 3, Math.min(400, d.widthMm - 2 * b)), 900) / 2;
    for (const x of [d.widthMm / 2 - half, d.widthMm / 2 + half]) out.push(line([x, b], [x, d.depthMm - b], "FIXTURES", { dash: true, ref: "floor-runner" }));
  }
  return out;
}

/**
 * A mirror's outline on an elevation: a rectangle, rounded corners or an
 * arched top (as `mirrorOutline` builds it in 3D).
 */
function mirrorPrims(x: number, y: number, w: number, h: number, style: MirrorStyle | null | undefined): Prim[] {
  const shape = style?.shape ?? "RECT";
  const tag = { ref: "mirror" };
  if (shape === "ARCH") {
    const r = w / 2;
    const top = Math.max(y, y + h - r);
    return [
      line([x, y], [x + w, y], "FIXTURES", tag),
      line([x + w, y], [x + w, top], "FIXTURES", tag),
      line([x, top], [x, y], "FIXTURES", tag),
      { t: "arc", cx: round(x + r), cy: round(top), r: round(r), a0: 0, a1: 180, layer: "FIXTURES", ...tag },
    ];
  }
  const r = shape === "ROUNDED" ? Math.max(0, Math.min(style?.radiusMm ?? 0, w / 2, h / 2)) : 0;
  if (r < 1) return [{ ...rectFrom([x, y], [x + w, y + h], "FIXTURES"), ...tag }];
  const [x0, y0, x1, y1] = [x, y, x + w, y + h];
  return [
    line([x0 + r, y0], [x1 - r, y0], "FIXTURES", tag),
    line([x1, y0 + r], [x1, y1 - r], "FIXTURES", tag),
    line([x1 - r, y1], [x0 + r, y1], "FIXTURES", tag),
    line([x0, y1 - r], [x0, y0 + r], "FIXTURES", tag),
    { t: "arc", cx: x1 - r, cy: y0 + r, r, a0: 270, a1: 0, layer: "FIXTURES", ...tag },
    { t: "arc", cx: x1 - r, cy: y1 - r, r, a0: 0, a1: 90, layer: "FIXTURES", ...tag },
    { t: "arc", cx: x0 + r, cy: y1 - r, r, a0: 90, a1: 180, layer: "FIXTURES", ...tag },
    { t: "arc", cx: x0 + r, cy: y0 + r, r, a0: 180, a1: 270, layer: "FIXTURES", ...tag },
  ];
}

/**
 * On an elevation: a glass wall's frame and glazing marks, or a two-tone
 * wall's split line (broken at the doors), then the skirting line, rails, the
 * mirror and the feature panel on that wall.
 */
function elevationFixtures(i: DrawingInput, layout: CabinLayout, wall: WallId): Prim[] {
  const L = wallLengthMm(wall, i.dimensions);
  const H = i.dimensions.heightMm;
  const out: Prim[] = [];
  const tr = wallTreatment(layout, wall);
  if (tr.glass) {
    // The pane inside its frame, two diagonal glazing strokes and a note.
    const inset = 50;
    out.push({ ...rectFrom([inset, Math.max(layout.skirtingMm, inset)], [L - inset, H - inset], "FIXTURES"), ref: `glass:${wall}` });
    const s0 = Math.min(L, H) * 0.12;
    for (const k of [0, 1])
      out.push(line([L * 0.18 + k * 90, H * 0.72], [L * 0.18 + k * 90 + s0, H * 0.72 + s0], "FIXTURES", { ref: `glass:${wall}` }));
    out.push({ t: "text", x: round(L / 2), y: round(H / 2), text: "GLASS", size: GLASS_TEXT_MM, layer: "TEXT", anchor: "middle", ref: `glass:${wall}` });
  } else if (tr.split) {
    const y = tr.split.heightMm;
    const holes = i.doors
      .filter((door) => door.wall === wall && y < (door.heightMm ?? H * 0.9))
      .map((door) => {
        const { a, b } = seat(door, i.dimensions);
        return [a, b] as [number, number];
      });
    for (const [a, b] of cut(0, L, holes)) out.push(line([a, y], [b, y], "FIXTURES", { ref: `split:${wall}` }));
  }
  if (layout.skirtingMm > 0) out.push(line([0, layout.skirtingMm], [L, layout.skirtingMm], "FIXTURES", { dash: true }));
  if (layout.handrail.walls.includes(wall))
    for (const [a, b] of railRuns(i, layout, wall)) out.push(line([a, layout.handrail.heightMm], [b, layout.handrail.heightMm], "FIXTURES"));
  for (const p of featurePanelsOf(layout)) {
    if (p.wall !== wall) continue;
    const [bottom, top] = panelBand(p, layout, H);
    out.push(rectFrom([p.offsetMm, bottom], [p.offsetMm + p.widthMm, Math.min(top, H - 20)], "FIXTURES"));
  }
  for (const m of mirrorsOf(layout))
    if (m.wall === wall) out.push(...mirrorPrims(m.offsetMm, m.bottomMm, m.widthMm, Math.min(m.heightMm, H - m.bottomMm), layout.mirrorStyle));
  out.push(...proElevation(i, layout, wall));
  return out;
}

/**
 * Design control v2 on an elevation: the panel seams (broken over doorways),
 * the mid-rail band (cut at the openings), the suspended ceiling's line and
 * the vision windows in the door leaves.
 */
function proElevation(i: DrawingInput, layout: CabinLayout, wall: WallId): Prim[] {
  const L = wallLengthMm(wall, i.dimensions);
  const H = i.dimensions.heightMm;
  const out: Prim[] = [];
  const tr = wallTreatment(layout, wall);
  const doors = i.doors
    .filter((door) => door.wall === wall)
    .map((door) => ({ door, ...seat(door, i.dimensions), h: Math.min(door.heightMm ?? Math.round(H * 0.9), H) }));
  if (tr.panels && !tr.glass) {
    for (const s of seamOffsets(tr.panels, L)) {
      const over = doors.find((o) => s > o.a && s < o.b);
      const from = over ? over.h : layout.skirtingMm;
      if (H - from > 10) out.push(line([s, from], [s, H], "FIXTURES", { ref: `panels:${wall}` }));
    }
  }
  if (tr.rail) {
    const half = tr.rail.sizeMm / 2;
    const holes = doors.filter((o) => tr.rail!.heightMm - half < o.h).map((o) => [o.a, o.b] as [number, number]);
    for (const [a, b] of cut(0, L, holes))
      for (const y of [tr.rail.heightMm - half, tr.rail.heightMm + half]) out.push(line([a, y], [b, y], "FIXTURES", { ref: `rail:${wall}` }));
  }
  const drop = layout.ceiling?.dropMm ?? 0;
  if (drop > 0) out.push(line([0, H - drop], [L, H - drop], "FIXTURES", { dash: true, ref: "ceiling-drop" }));
  const v = layout.carDoor?.vision;
  if (v && cabinCarriesDoorLeaves(i.elevatorType))
    for (const o of doors) {
      const n = leavesOf(o.opening);
      const leaf = o.w / n;
      for (let k = 0; k < n; k++) {
        const cx = o.a + leaf * (k + 0.5);
        const vw = Math.min(v.widthMm, leaf - 60);
        const top = Math.min(v.bottomMm + v.heightMm, o.h - 50);
        if (vw > 0 && top > v.bottomMm) out.push({ ...rectFrom([cx - vw / 2, v.bottomMm], [cx + vw / 2, top], "DOORS"), ref: o.door.id });
      }
    }
  return out;
}

/* ---------------------------------------------------------------- landing */

/**
 * The landing outside the first door, seen from the lobby (design control
 * v2): a slice of lobby wall, the door opening and its architrave (narrow,
 * wide or a portal with its header), the hall call station (LOP) beside the
 * door and the lantern / floor display above it, with the door's width and
 * height, the frame's outer width and the LOP's height. x runs as the lobby
 * sees it (left → right), from the wall's start corner on FRONT / LEFT and
 * from its end on BACK / RIGHT.
 */
export function landingSheet(i: DrawingInput): Sheet {
  const door = i.doors[0];
  const spec = i.layout?.landing;
  if (!door || !spec) return withExtents("Landing elevation", []);
  const d = i.dimensions;
  const L = wallLengthMm(door.wall, d);
  const H = d.heightMm;
  const { a: s0, w } = seat(door, d);
  const flip = door.wall === "BACK" || door.wall === "RIGHT";
  const a = flip ? L - s0 - w : s0;
  const b = a + w;
  const h = Math.min(door.heightMm ?? Math.round(H * 0.9), H);
  const fw = LANDING_FRAME_MM[spec.frame];
  const header = spec.frame === "PORTAL" ? 320 : fw;
  const prims: Prim[] = [];
  const tag = { ref: "landing" };
  // Lobby wall slice and floor line.
  prims.push({ ...rectFrom([a - 1100, 0], [b + 1100, H + 350], "CABIN"), ...tag });
  // Door opening with the closed landing door's centre seam.
  prims.push({ ...rectFrom([a, 0], [b, h], "DOORS"), ref: door.id });
  prims.push(line([a + w / 2, 0], [a + w / 2, h], "DOORS", { ref: door.id }));
  // Architrave: its outer edge (the inner edge is the opening).
  prims.push({ ...rectFrom([a - fw, 0], [b + fw, h + header], "FIXTURES"), ref: "landing-frame" });
  if (spec.frame === "PORTAL") prims.push({ ...rectFrom([a - fw - 40, h + header], [b + fw + 40, h + header + 50], "FIXTURES"), ref: "landing-frame" });
  // Hall call station.
  const lopX = spec.lop.side === "LEFT" ? a - fw - 160 : b + fw + 160;
  const lopY = spec.lop.heightMm;
  prims.push({ ...rectFrom([lopX - 50, lopY - 120], [lopX + 50, lopY + 120], "COP"), ref: "landing-lop" });
  prims.push({ t: "text", x: lopX, y: lopY + 160, text: "LOP", size: 60, layer: "TEXT", anchor: "middle", ref: "landing-lop" });
  // Lantern / floor display.
  if (spec.indicator !== "NONE") {
    const iw = spec.indicator === "DISPLAY" ? 340 : 220;
    const iy = h + Math.max(header / 2, 160);
    prims.push({ ...rectFrom([a + w / 2 - iw / 2, iy - 55], [a + w / 2 + iw / 2, iy + 55], "COP"), ref: "landing-indicator" });
  }
  // Dimensions: door width under it, frame outer width above, door and LOP heights at the sides.
  prims.push(...dimLine(a, 0, b, 0, -DOOR_DIM_MM, mm(w)));
  prims.push(...dimLine(a - fw, h + header, b + fw, h + header, OVERALL_DIM_MM - 100, mm(w + 2 * fw)));
  prims.push(...dimLine(b + 1100, 0, b + 1100, h, -DOOR_DIM_MM, mm(h)));
  prims.push(...dimLine(a - 1100, 0, a - 1100, lopY, DOOR_DIM_MM, mm(lopY)));
  return withExtents("Landing elevation", prims);
}

/* -------------------------------------------------------------- combined */

/**
 * Plan, front and left side laid out left → right with 600 mm gaps, bottoms
 * aligned, each captioned, above a title-block row (name · type · date). Text
 * passes through unchanged; exporters that need ASCII sanitise it themselves.
 */
export function combinedSheet(i: DrawingInput, titleBlock: { name: string; type: string; date: string }): Sheet {
  const parts = [
    { sheet: planSheet(i), caption: "PLAN" },
    { sheet: elevationSheet(i, "FRONT"), caption: "FRONT" },
    { sheet: elevationSheet(i, "LEFT"), caption: "SIDE (LEFT)" },
    // v2: the landing, when the design sets one.
    ...(i.layout?.landing && i.doors.length ? [{ sheet: landingSheet(i), caption: "LANDING" }] : []),
  ];
  const titleRow = TITLE_TEXT_MM * 3; // title text + breathing room
  const captionRow = CAPTION_TEXT_MM * 3;
  const baseY = titleRow + captionRow;
  const prims: Prim[] = [];
  let x = 0;
  for (const { sheet, caption } of parts) {
    const b = sheetBounds(sheet);
    prims.push(...translatePrims(sheet.prims, x - b.minX, baseY - b.minY));
    prims.push({
      t: "text",
      x: round(x + (b.maxX - b.minX) / 2),
      y: titleRow + CAPTION_TEXT_MM,
      text: caption,
      size: CAPTION_TEXT_MM,
      layer: "TEXT",
      anchor: "middle",
    });
    x += b.maxX - b.minX + SHEET_GAP_MM;
  }
  const right = x - SHEET_GAP_MM;
  const y = TITLE_TEXT_MM;
  prims.push(
    { t: "text", x: 0, y, text: titleBlock.name, size: TITLE_TEXT_MM, layer: "TEXT", anchor: "start" },
    { t: "text", x: round(right / 2), y, text: titleBlock.type, size: TITLE_TEXT_MM, layer: "TEXT", anchor: "middle" },
    { t: "text", x: right, y, text: titleBlock.date, size: TITLE_TEXT_MM, layer: "TEXT", anchor: "end" },
  );
  const sheet = withExtents(titleBlock.name, prims);
  const b = sheetBounds(sheet);
  return { ...sheet, prims: translatePrims(sheet.prims, -b.minX, -b.minY) };
}

/* ---------------------------------------------------------------- extents */

/** Shift every prim by (dx, dy). */
export function translatePrims(prims: Prim[], dx: number, dy: number): Prim[] {
  return prims.map((p) => {
    switch (p.t) {
      case "line":
        return { ...p, x1: round(p.x1 + dx), y1: round(p.y1 + dy), x2: round(p.x2 + dx), y2: round(p.y2 + dy) };
      case "rect":
        return { ...p, x: round(p.x + dx), y: round(p.y + dy) };
      case "arc":
        return { ...p, cx: round(p.cx + dx), cy: round(p.cy + dy) };
      case "text":
        return { ...p, x: round(p.x + dx), y: round(p.y + dy) };
    }
  });
}

/** Rough glyph advance as a fraction of text size (for extents only). */
const CHAR_ADVANCE = 0.6;

function primPoints(p: Prim): V[] {
  switch (p.t) {
    case "line":
      return [
        [p.x1, p.y1],
        [p.x2, p.y2],
      ];
    case "rect":
      return [
        [p.x, p.y],
        [p.x + p.w, p.y + p.h],
      ];
    case "arc": {
      // End points plus every axis extreme the sweep passes.
      const sweep = norm360(p.a1 - p.a0) || 360;
      const angles = [p.a0, p.a0 + sweep, ...[0, 90, 180, 270, 360, 450, 540, 630].filter((q) => q > p.a0 && q < p.a0 + sweep)];
      return angles.map((deg) => [p.cx + p.r * Math.cos((deg * Math.PI) / 180), p.cy + p.r * Math.sin((deg * Math.PI) / 180)]);
    }
    case "text": {
      const w = p.text.length * p.size * CHAR_ADVANCE;
      const start = p.anchor === "middle" ? -w / 2 : p.anchor === "end" ? -w : 0;
      const rad = ((p.rotate ?? 0) * Math.PI) / 180;
      const [c, s] = [Math.cos(rad), Math.sin(rad)];
      const local: V[] = [
        [start, 0],
        [start + w, 0],
        [start, p.size],
        [start + w, p.size],
      ];
      return local.map(([u, v]) => [p.x + u * c - v * s, p.y + u * s + v * c]);
    }
  }
}

/** The extents of a sheet's prims (text estimated from its size and length). */
export function sheetBounds(sheet: Pick<Sheet, "prims">): { minX: number; minY: number; maxX: number; maxY: number } {
  const pts = sheet.prims.flatMap(primPoints);
  if (!pts.length) return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  return {
    minX: Math.min(...pts.map((p) => p[0])),
    minY: Math.min(...pts.map((p) => p[1])),
    maxX: Math.max(...pts.map((p) => p[0])),
    maxY: Math.max(...pts.map((p) => p[1])),
  };
}

function withExtents(title: string, prims: Prim[]): Sheet {
  const b = sheetBounds({ prims });
  return { title, width: b.maxX - b.minX, height: b.maxY - b.minY, prims };
}
