/**
 * Design control v2 — the Pro depth of the cabin layout (see the v2 layout
 * contract): wall panelisation and mid-rails, several feature panels and
 * mirrors, mirror and handrail styles, the ceiling's light layout and drop,
 * the floor's border and pattern, the car door's details, corner trims and
 * the landing outside the car.
 *
 * Every field is optional on CabinLayout (layout.ts): absent = today's
 * behaviour. This module holds the types, their limits and defaults, the
 * cleaning (`normalizeProDesign`), the rules (`validatePro`) and the pure
 * geometry the 3D view and the drawings share (panel seams, handrail runs
 * that wrap corners, floor pattern tiles).
 *
 * Pure: no React, no DOM, no three.js.
 */
import { WALLS, wallLengthMm, type Dimensions, type DoorOpening, type DoorPlacement, type WallId } from "./geometry";
import {
  CLEARANCE_MM,
  COP_BAND,
  copSpan,
  doorSpans,
  freeRuns,
  handrailRuns,
  type CabinLayout,
  type FeaturePanelPlacement,
  type LayoutContext,
  type LayoutIssue,
  type MirrorPlacement,
  type WallTreatment,
} from "./layout";

type Span = [number, number];
type Pt = [number, number];

/* ------------------------------------------------------------------ types */

export type JointStyle = "FLUSH" | "V_GROOVE" | "STEEL_STRIP";
export interface WallPanels {
  /** 1..8 vertical panels across the wall (derived from widthMm when that is set). */
  count: number;
  /** Nominal panel width, 200..1500; when set it wins over `count`. */
  widthMm: number | null;
  joint: JointStyle;
  /** Strip finish for STEEL_STRIP joints (a wall finish); null = brushed steel. */
  jointOptionId: string | null;
}
export interface WallRail {
  /** Centre line from the floor, 200..(cabin height − 200). */
  heightMm: number;
  /** Band height, 20..200. */
  sizeMm: number;
  /** A wall finish; null = brushed steel. */
  optionId: string | null;
}

export interface LedEdges {
  top: boolean;
  bottom: boolean;
  sides: boolean;
}

export type MirrorShape = "RECT" | "ROUNDED" | "ARCH" | "FULL_HEIGHT" | "STRIP";
export type MirrorFrame = "NONE" | "THIN_STEEL" | "BRONZE";
export type MirrorTint = "CLEAR" | "BRONZE" | "GREY";
export interface MirrorStyle {
  shape: MirrorShape;
  /** Corner radius for ROUNDED (0..300); ARCH always uses half the width. */
  radiusMm: number;
  frame: MirrorFrame;
  tint: MirrorTint;
}

export type HandrailProfile = "ROUND" | "FLAT" | "OVAL" | "DOUBLE_TUBE";
export type HandrailEnds = "RETURN_TO_WALL" | "ROUNDED" | "OPEN";
export interface HandrailStyle {
  profile: HandrailProfile;
  /** Tube diameter, 25..60 (a FLAT bar's height). */
  diameterMm: number;
  /** A wall finish (metals live there); null = the handrail option's own finish. */
  optionId: string | null;
  ends: HandrailEnds;
  /** Rails on two adjacent walls meet in the corner. */
  wrapCorners: boolean;
}

export type CeilingLightLayout = "SPOTS" | "LINEAR" | "CENTRE_PANEL" | "PERIMETER";
export type LinearDirection = "ALONG_DEPTH" | "ALONG_WIDTH";
export interface CeilingLights {
  layout: CeilingLightLayout;
  rows: number;
  cols: number;
  count: number;
  direction: LinearDirection;
  spotDiameterMm: number;
}
export interface CeilingSpec {
  /** null = the ceiling option's own lights. */
  lights: CeilingLights | null;
  /** Perimeter frame (a wall finish); null = no frame. */
  frameOptionId: string | null;
  /** Suspended ceiling, 0..300 below the roof. */
  dropMm: number;
}

export type FloorPattern = "PLAIN" | "CHECKER" | "DIAGONAL" | "RUNNER";
export interface FloorSpec {
  /** Inlay border width, 0..300. */
  borderMm: number;
  /** A FLOOR finish for the border and the pattern's accent; null = a dark contrast. */
  borderOptionId: string | null;
  pattern: FloorPattern;
  /** Threshold finish (a wall finish — metals); null = aluminium. */
  sillOptionId: string | null;
}

export type DoorPanelStyle = "PLAIN" | "HAIRLINE_ETCHED" | "PATTERN";
export interface VisionPanel {
  widthMm: number;
  heightMm: number;
  bottomMm: number;
}
export interface CarDoorSpec {
  style: DoorPanelStyle;
  /** A glass window in each leaf; null = none. */
  vision: VisionPanel | null;
  /** Door frame / jamb finish (a wall finish); null = as the door. */
  frameOptionId: string | null;
}

export type CornerProfile = "SQUARE" | "ROUNDED_TRIM" | "STEEL_ANGLE";
export interface CornerSpec {
  profile: CornerProfile;
  /** Trim finish (a wall finish); null = brushed steel. */
  optionId: string | null;
}

export type LandingFrame = "NARROW" | "WIDE" | "PORTAL";
export type LopStyle = "BUTTONS" | "TOUCH";
export type LopSide = "LEFT" | "RIGHT";
export type LandingIndicator = "NONE" | "ARROWS" | "DISPLAY";
export interface LandingSpec {
  frame: LandingFrame;
  frameOptionId: string | null;
  lop: { style: LopStyle; side: LopSide; heightMm: number };
  indicator: LandingIndicator;
  /** Landing wall finish — a preview only (the building's scope). */
  wallOptionId: string | null;
}

/** The v2 fields CabinLayout carries (all optional). */
export interface ProLayoutFields {
  /** Placement: 0..4 feature panels on any walls (replaces the single `featurePanel`). */
  featurePanels?: FeaturePanelPlacement[];
  /** Placement: a second mirror (0..1), so at most two in the car. */
  extraMirrors?: MirrorPlacement[];
  mirrorStyle?: MirrorStyle | null;
  handrailStyle?: HandrailStyle | null;
  ceiling?: CeilingSpec | null;
  floor?: FloorSpec | null;
  carDoor?: CarDoorSpec | null;
  corners?: CornerSpec | null;
  landing?: LandingSpec | null;
}

import { PRO_DESIGN_KEYS, PRO_PLACEMENT_KEYS } from "./layout-keys";
export { PRO_DESIGN_KEYS, PRO_PLACEMENT_KEYS };

/* ---------------------------------------------------------------- limits */

export const JOINTS: JointStyle[] = ["FLUSH", "V_GROOVE", "STEEL_STRIP"];
export const PANELS_MIN = 1;
export const PANELS_MAX = 8;
export const PANEL_WIDTH_MIN = 200;
export const PANEL_WIDTH_MAX = 1500;
/** Sheet stock: a panel wider than this needs a joint. */
export const PANEL_SHEET_MAX_MM = 1250;
export const RAIL_MARGIN_MM = 200;
export const RAIL_SIZE_MIN = 20;
export const RAIL_SIZE_MAX = 200;
export const FEATURE_PANELS_MAX = 4;
export const MIRRORS_MAX = 2;
export const MIRROR_SHAPES: MirrorShape[] = ["RECT", "ROUNDED", "ARCH", "FULL_HEIGHT", "STRIP"];
export const MIRROR_FRAMES: MirrorFrame[] = ["NONE", "THIN_STEEL", "BRONZE"];
export const MIRROR_TINTS: MirrorTint[] = ["CLEAR", "BRONZE", "GREY"];
export const MIRROR_RADIUS_MAX = 300;
export const STRIP_MIRROR_MM = 300;
export const HANDRAIL_PROFILES: HandrailProfile[] = ["ROUND", "FLAT", "OVAL", "DOUBLE_TUBE"];
export const HANDRAIL_ENDS: HandrailEnds[] = ["RETURN_TO_WALL", "ROUNDED", "OPEN"];
export const HANDRAIL_DIAMETER_MIN = 25;
export const HANDRAIL_DIAMETER_MAX = 60;
/** How far a rail's centre stands off the wall (the 3D view and the plan use it). */
export const RAIL_STANDOFF_MM = 60;
export const LIGHT_LAYOUTS: CeilingLightLayout[] = ["SPOTS", "LINEAR", "CENTRE_PANEL", "PERIMETER"];
export const LINEAR_DIRECTIONS: LinearDirection[] = ["ALONG_DEPTH", "ALONG_WIDTH"];
export const GRID_MAX = 6;
export const SPOT_MIN_MM = 40;
export const SPOT_MAX_MM = 150;
export const DROP_MAX_MM = 300;
/** EN 81-20: a car's clear height is at least 2000 mm. */
export const CLEAR_HEIGHT_MIN_MM = 2000;
export const FLOOR_PATTERNS: FloorPattern[] = ["PLAIN", "CHECKER", "DIAGONAL", "RUNNER"];
export const FLOOR_BORDER_MAX = 300;
/** Size of one checker / diagonal tile. */
export const FLOOR_TILE_MM = 400;
export const DOOR_STYLES: DoorPanelStyle[] = ["PLAIN", "HAIRLINE_ETCHED", "PATTERN"];
export const VISION_MIN_W = 80;
export const VISION_MIN_H = 150;
export const CORNER_PROFILES: CornerProfile[] = ["SQUARE", "ROUNDED_TRIM", "STEEL_ANGLE"];
export const LANDING_FRAMES: LandingFrame[] = ["NARROW", "WIDE", "PORTAL"];
/** Architrave face width per frame style. */
export const LANDING_FRAME_MM: Record<LandingFrame, number> = { NARROW: 50, WIDE: 120, PORTAL: 250 };
export const LOP_STYLES: LopStyle[] = ["BUTTONS", "TOUCH"];
export const LOP_SIDES: LopSide[] = ["LEFT", "RIGHT"];
export const LANDING_INDICATORS: LandingIndicator[] = ["NONE", "ARROWS", "DISPLAY"];
export const LOP_HEIGHT_MIN = 900;
export const LOP_HEIGHT_MAX = 1200;

export const PANELS_DEFAULT: WallPanels = { count: 3, widthMm: null, joint: "V_GROOVE", jointOptionId: null };
export const RAIL_DEFAULT: WallRail = { heightMm: 1000, sizeMm: 80, optionId: null };
export const MIRROR_STYLE_DEFAULT: MirrorStyle = { shape: "RECT", radiusMm: 80, frame: "NONE", tint: "CLEAR" };
export const HANDRAIL_STYLE_DEFAULT: HandrailStyle = { profile: "ROUND", diameterMm: 40, optionId: null, ends: "RETURN_TO_WALL", wrapCorners: false };
export const LIGHTS_DEFAULT: CeilingLights = { layout: "SPOTS", rows: 2, cols: 2, count: 2, direction: "ALONG_DEPTH", spotDiameterMm: 80 };
export const CEILING_DEFAULT: CeilingSpec = { lights: null, frameOptionId: null, dropMm: 0 };
export const FLOOR_DEFAULT: FloorSpec = { borderMm: 100, borderOptionId: null, pattern: "PLAIN", sillOptionId: null };
export const VISION_DEFAULT: VisionPanel = { widthMm: 150, heightMm: 600, bottomMm: 1000 };
export const CAR_DOOR_DEFAULT: CarDoorSpec = { style: "PLAIN", vision: null, frameOptionId: null };
export const CORNERS_DEFAULT: CornerSpec = { profile: "SQUARE", optionId: null };
export const LANDING_DEFAULT: LandingSpec = {
  frame: "NARROW",
  frameOptionId: null,
  lop: { style: "BUTTONS", side: "RIGHT", heightMm: 1000 },
  indicator: "NONE",
  wallOptionId: null,
};

/* --------------------------------------------------------------- helpers */

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), Math.max(lo, hi));
const num = (v: unknown, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? v : fallback);
const idOr = (v: unknown): string | null => (typeof v === "string" && v.length > 0 ? v : null);
const oneOf = <T extends string>(v: unknown, list: readonly T[], fallback: T): T => (list.includes(v as T) ? (v as T) : fallback);
const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const overlaps = (a: Span, b: Span, gap = 0) => a[0] < b[1] + gap && b[0] < a[1] + gap;
const r = Math.round;

/** Every feature panel: the array when the layout carries one, else the legacy single panel. */
export function featurePanelsOf(layout: Partial<CabinLayout> | null | undefined): FeaturePanelPlacement[] {
  if (!layout) return [];
  if (Array.isArray(layout.featurePanels)) return layout.featurePanels;
  return layout.featurePanel ? [layout.featurePanel] : [];
}

/** Every mirror: the first one, then the extra ones (at most two in all). */
export function mirrorsOf(layout: Partial<CabinLayout> | null | undefined): MirrorPlacement[] {
  if (!layout) return [];
  return [...(layout.mirror ? [layout.mirror] : []), ...(layout.extraMirrors ?? [])].slice(0, MIRRORS_MAX);
}

/** A feature panel's height band: from the skirting (or its bottom) to the ceiling (or its height). */
export function panelBand(p: FeaturePanelPlacement, layout: Pick<CabinLayout, "skirtingMm">, heightMm: number): Span {
  const bottom = p.bottomMm ?? layout.skirtingMm;
  const top = p.heightMm != null ? Math.min(heightMm, bottom + p.heightMm) : heightMm;
  return [bottom, top];
}

/** Which edges of a feature panel are lit (legacy `led` = the long sides). */
export function ledEdgesOf(p: FeaturePanelPlacement): LedEdges {
  if (p.ledEdges) return p.ledEdges;
  return { top: false, bottom: false, sides: !!p.led };
}

/** How many panels a wall is cut into. */
export function panelCount(panels: WallPanels, wallLength: number): number {
  if (panels.widthMm) return clamp(Math.ceil(wallLength / panels.widthMm), PANELS_MIN, PANELS_MAX);
  return clamp(Math.round(panels.count), PANELS_MIN, PANELS_MAX);
}

/** Seam offsets along a wall (plan convention), between equal panels. */
export function seamOffsets(panels: WallPanels, wallLength: number): number[] {
  const n = panelCount(panels, wallLength);
  return Array.from({ length: n - 1 }, (_, i) => r(((i + 1) * wallLength) / n));
}

/** Leaves per door, by how it opens. */
export function leavesOf(opening: DoorOpening | undefined): number {
  switch (opening) {
    case "SIDE_3":
      return 3;
    case "SWING":
    case "VERTICAL_BIPARTING":
      return 1;
    default:
      return 2;
  }
}

/** The widest vision window every door's leaves can take (leaf width − 100 mm). */
export function visionMaxWidth(doors: DoorPlacement[]): number {
  if (!doors.length) return 400;
  return Math.max(VISION_MIN_W, Math.min(...doors.map((d) => Math.floor(d.widthMm / leavesOf(d.opening)) - 100)));
}

/** The highest a vision window may reach: 150 mm under the lowest door head. */
export function visionMaxTop(doors: DoorPlacement[], heightMm: number): number {
  const heads = doors.map((d) => d.heightMm ?? 2100);
  return (heads.length ? Math.min(...heads) : heightMm) - 150;
}

/** The deepest drop the ceiling can take: it must clear every door head by 50 mm. */
export function maxCeilingDrop(doors: DoorPlacement[], heightMm: number): number {
  const head = Math.max(0, ...doors.map((d) => d.heightMm ?? 2100));
  return clamp(heightMm - head - 50, 0, DROP_MAX_MM);
}

/* ------------------------------------------------------- handrail corners */

type End = "start" | "end";
/** The car's four corners as the two wall ends that meet there (plan conventions, geometry.ts). */
export const CORNERS: Array<{ id: string; a: [WallId, End]; b: [WallId, End] }> = [
  { id: "FRONT_LEFT", a: ["FRONT", "start"], b: ["LEFT", "end"] },
  { id: "FRONT_RIGHT", a: ["FRONT", "end"], b: ["RIGHT", "end"] },
  { id: "BACK_LEFT", a: ["BACK", "start"], b: ["LEFT", "start"] },
  { id: "BACK_RIGHT", a: ["BACK", "end"], b: ["RIGHT", "start"] },
];

const touches = (run: Span, end: End, len: number) => (end === "start" ? run[0] <= CLEARANCE_MM + 1 : run[1] >= len - CLEARANCE_MM - 1);

/** The corners where the handrail wraps round (both walls railed, both runs reaching the corner). */
export function handrailWrapCorners(layout: CabinLayout, ctx: LayoutContext): string[] {
  if (!layout.handrailStyle?.wrapCorners) return [];
  const walls = layout.handrail.walls;
  const out: string[] = [];
  for (const c of CORNERS) {
    const [wa, ea] = c.a;
    const [wb, eb] = c.b;
    if (!walls.includes(wa) || !walls.includes(wb)) continue;
    const la = wallLengthMm(wa, ctx.dimensions);
    const lb = wallLengthMm(wb, ctx.dimensions);
    const ra = handrailRuns(wa, layout, ctx);
    const rb = handrailRuns(wb, layout, ctx);
    if (ra.some((run) => touches(run, ea, la)) && rb.some((run) => touches(run, eb, lb))) out.push(c.id);
  }
  return out;
}

/**
 * The handrail pieces on a wall as built: the free runs, stretched to meet
 * the neighbouring wall's rail at every wrapped corner (the rails' centres
 * meet RAIL_STANDOFF_MM off both walls).
 */
export function handrailSegments(wall: WallId, layout: CabinLayout, ctx: LayoutContext): Span[] {
  const runs = handrailRuns(wall, layout, ctx);
  const wraps = handrailWrapCorners(layout, ctx);
  if (!wraps.length) return runs;
  const len = wallLengthMm(wall, ctx.dimensions);
  const ends = new Set<End>();
  for (const c of CORNERS) {
    if (!wraps.includes(c.id)) continue;
    if (c.a[0] === wall) ends.add(c.a[1]);
    if (c.b[0] === wall) ends.add(c.b[1]);
  }
  return runs.map(([a, b]): Span => [
    ends.has("start") && touches([a, b], "start", len) ? RAIL_STANDOFF_MM : a,
    ends.has("end") && touches([a, b], "end", len) ? len - RAIL_STANDOFF_MM : b,
  ]);
}

/** Which ends of a wall (plan convention) wrap round a corner into the neighbouring rail. */
export function wrappedEnds(wall: WallId, layout: CabinLayout, ctx: LayoutContext): { start: boolean; end: boolean } {
  const wraps = handrailWrapCorners(layout, ctx);
  const out = { start: false, end: false };
  for (const c of CORNERS) {
    if (!wraps.includes(c.id)) continue;
    for (const [w, end] of [c.a, c.b]) if (w === wall) out[end] = true;
  }
  return out;
}

/* ------------------------------------------------------------ floor tiles */

/** Clip a convex polygon to an axis-aligned rectangle (Sutherland–Hodgman). */
export function clipToRect(poly: Pt[], x0: number, y0: number, x1: number, y1: number): Pt[] {
  const edges: Array<[(p: Pt) => boolean, (a: Pt, b: Pt) => Pt]> = [
    [(p) => p[0] >= x0, (a, b) => [x0, a[1] + ((b[1] - a[1]) * (x0 - a[0])) / (b[0] - a[0])]],
    [(p) => p[0] <= x1, (a, b) => [x1, a[1] + ((b[1] - a[1]) * (x1 - a[0])) / (b[0] - a[0])]],
    [(p) => p[1] >= y0, (a, b) => [a[0] + ((b[0] - a[0]) * (y0 - a[1])) / (b[1] - a[1]), y0]],
    [(p) => p[1] <= y1, (a, b) => [a[0] + ((b[0] - a[0]) * (y1 - a[1])) / (b[1] - a[1]), y1]],
  ];
  let out = poly;
  for (const [inside, cross] of edges) {
    const input = out;
    out = [];
    for (let i = 0; i < input.length; i++) {
      const cur = input[i];
      const prev = input[(i + input.length - 1) % input.length];
      if (inside(cur)) {
        if (!inside(prev)) out.push(cross(prev, cur));
        out.push(cur);
      } else if (inside(prev)) out.push(cross(prev, cur));
    }
    if (!out.length) return [];
  }
  return out;
}

const area = (p: Pt[]) => Math.abs(p.reduce((s, a, i) => s + a[0] * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * a[1], 0)) / 2;

/**
 * The accent tiles of a floor pattern inside the border, as polygons in plan
 * mm (origin at the inside front-left corner, y towards the back): checker
 * squares, 45° diamonds, or one runner strip from the door to the back wall.
 */
export function floorAccentTiles(
  pattern: FloorPattern,
  dims: Pick<Dimensions, "widthMm" | "depthMm">,
  borderMm: number,
  tileMm = FLOOR_TILE_MM,
): Pt[][] {
  const x0 = borderMm,
    y0 = borderMm,
    x1 = dims.widthMm - borderMm,
    y1 = dims.depthMm - borderMm;
  if (x1 - x0 <= 0 || y1 - y0 <= 0) return [];
  const tiles: Pt[][] = [];
  if (pattern === "CHECKER") {
    for (let i = 0; x0 + i * tileMm < x1; i++)
      for (let j = 0; y0 + j * tileMm < y1; j++) {
        if ((i + j) % 2) continue;
        const sq: Pt[] = [
          [x0 + i * tileMm, y0 + j * tileMm],
          [x0 + (i + 1) * tileMm, y0 + j * tileMm],
          [x0 + (i + 1) * tileMm, y0 + (j + 1) * tileMm],
          [x0 + i * tileMm, y0 + (j + 1) * tileMm],
        ];
        tiles.push(clipToRect(sq, x0, y0, x1, y1));
      }
  } else if (pattern === "DIAGONAL") {
    // Squares in a 45° grid: u = (x + y)/√2, v = (y − x)/√2, measured from the centre.
    const cx = (x0 + x1) / 2,
      cy = (y0 + y1) / 2;
    const s = tileMm;
    const reach = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / s / 2) + 1;
    const toXY = (u: number, v: number): Pt => [cx + (u - v) / Math.SQRT2, cy + (u + v) / Math.SQRT2];
    for (let i = -reach; i < reach; i++)
      for (let j = -reach; j < reach; j++) {
        if ((((i + j) % 2) + 2) % 2) continue;
        const sq = [toXY(i * s, j * s), toXY((i + 1) * s, j * s), toXY((i + 1) * s, (j + 1) * s), toXY(i * s, (j + 1) * s)];
        tiles.push(clipToRect(sq, x0, y0, x1, y1));
      }
  } else if (pattern === "RUNNER") {
    const w = clamp((x1 - x0) / 3, Math.min(400, x1 - x0), 900);
    const cx = (x0 + x1) / 2;
    tiles.push([
      [cx - w / 2, y0],
      [cx + w / 2, y0],
      [cx + w / 2, y1],
      [cx - w / 2, y1],
    ]);
  }
  return tiles
    .filter((t) => t.length >= 3 && area(t) > 1)
    .map((t) => t.map(([x, y]): Pt => [Math.round(x * 10) / 10, Math.round(y * 10) / 10]));
}

/* ---------------------------------------------------------- normalisation */

/** A wall's panelisation, cleaned for a wall `wallLength` long (count derived from the width). */
export function normalizePanels(raw: unknown, wallLength: number): WallPanels | null {
  const p = obj(raw);
  if (!p) return null;
  const widthMm = p.widthMm == null ? null : r(clamp(num(p.widthMm, PANEL_WIDTH_MIN), PANEL_WIDTH_MIN, PANEL_WIDTH_MAX));
  const out: WallPanels = {
    count: r(clamp(num(p.count, PANELS_DEFAULT.count), PANELS_MIN, PANELS_MAX)),
    widthMm,
    joint: oneOf(p.joint, JOINTS, PANELS_DEFAULT.joint),
    jointOptionId: idOr(p.jointOptionId),
  };
  if (widthMm) out.count = panelCount(out, wallLength);
  return out;
}

export function normalizeRail(raw: unknown, heightMm: number): WallRail | null {
  const p = obj(raw);
  if (!p) return null;
  return {
    heightMm: r(clamp(num(p.heightMm, RAIL_DEFAULT.heightMm), RAIL_MARGIN_MM, heightMm - RAIL_MARGIN_MM)),
    sizeMm: r(clamp(num(p.sizeMm, RAIL_DEFAULT.sizeMm), RAIL_SIZE_MIN, RAIL_SIZE_MAX)),
    optionId: idOr(p.optionId),
  };
}

export function normalizeLedEdges(raw: unknown): LedEdges | null {
  const p = obj(raw);
  return p ? { top: p.top === true, bottom: p.bottom === true, sides: p.sides === true } : null;
}

export function normalizeMirrorStyle(raw: unknown): MirrorStyle | null {
  const p = obj(raw);
  if (!p) return null;
  return {
    shape: oneOf(p.shape, MIRROR_SHAPES, "RECT"),
    radiusMm: r(clamp(num(p.radiusMm, MIRROR_STYLE_DEFAULT.radiusMm), 0, MIRROR_RADIUS_MAX)),
    frame: oneOf(p.frame, MIRROR_FRAMES, "NONE"),
    tint: oneOf(p.tint, MIRROR_TINTS, "CLEAR"),
  };
}

export function normalizeHandrailStyle(raw: unknown): HandrailStyle | null {
  const p = obj(raw);
  if (!p) return null;
  return {
    profile: oneOf(p.profile, HANDRAIL_PROFILES, "ROUND"),
    diameterMm: r(clamp(num(p.diameterMm, HANDRAIL_STYLE_DEFAULT.diameterMm), HANDRAIL_DIAMETER_MIN, HANDRAIL_DIAMETER_MAX)),
    optionId: idOr(p.optionId),
    ends: oneOf(p.ends, HANDRAIL_ENDS, "RETURN_TO_WALL"),
    wrapCorners: p.wrapCorners === true,
  };
}

export function normalizeCeiling(raw: unknown): CeilingSpec | null {
  const p = obj(raw);
  if (!p) return null;
  const l = obj(p.lights);
  const n = (v: unknown, d: number, lo: number, hi: number) => r(clamp(num(v, d), lo, hi));
  return {
    lights: l
      ? {
          layout: oneOf(l.layout, LIGHT_LAYOUTS, "SPOTS"),
          rows: n(l.rows, LIGHTS_DEFAULT.rows, 1, GRID_MAX),
          cols: n(l.cols, LIGHTS_DEFAULT.cols, 1, GRID_MAX),
          count: n(l.count, LIGHTS_DEFAULT.count, 1, GRID_MAX),
          direction: oneOf(l.direction, LINEAR_DIRECTIONS, "ALONG_DEPTH"),
          spotDiameterMm: n(l.spotDiameterMm, LIGHTS_DEFAULT.spotDiameterMm, SPOT_MIN_MM, SPOT_MAX_MM),
        }
      : null,
    frameOptionId: idOr(p.frameOptionId),
    dropMm: n(p.dropMm, 0, 0, DROP_MAX_MM),
  };
}

export function normalizeFloor(raw: unknown): FloorSpec | null {
  const p = obj(raw);
  if (!p) return null;
  return {
    borderMm: r(clamp(num(p.borderMm, FLOOR_DEFAULT.borderMm), 0, FLOOR_BORDER_MAX)),
    borderOptionId: idOr(p.borderOptionId),
    pattern: oneOf(p.pattern, FLOOR_PATTERNS, "PLAIN"),
    sillOptionId: idOr(p.sillOptionId),
  };
}

export function normalizeCarDoor(raw: unknown, heightMm: number): CarDoorSpec | null {
  const p = obj(raw);
  if (!p) return null;
  const v = obj(p.vision);
  return {
    style: oneOf(p.style, DOOR_STYLES, "PLAIN"),
    vision: v
      ? {
          widthMm: r(clamp(num(v.widthMm, VISION_DEFAULT.widthMm), VISION_MIN_W, 1000)),
          heightMm: r(clamp(num(v.heightMm, VISION_DEFAULT.heightMm), VISION_MIN_H, heightMm)),
          bottomMm: r(clamp(num(v.bottomMm, VISION_DEFAULT.bottomMm), 300, heightMm)),
        }
      : null,
    frameOptionId: idOr(p.frameOptionId),
  };
}

export function normalizeCorners(raw: unknown): CornerSpec | null {
  const p = obj(raw);
  return p ? { profile: oneOf(p.profile, CORNER_PROFILES, "SQUARE"), optionId: idOr(p.optionId) } : null;
}

export function normalizeLanding(raw: unknown): LandingSpec | null {
  const p = obj(raw);
  if (!p) return null;
  const lop = obj(p.lop) ?? {};
  return {
    frame: oneOf(p.frame, LANDING_FRAMES, "NARROW"),
    frameOptionId: idOr(p.frameOptionId),
    lop: {
      style: oneOf(lop.style, LOP_STYLES, "BUTTONS"),
      side: oneOf(lop.side, LOP_SIDES, "RIGHT"),
      heightMm: r(clamp(num(lop.heightMm, LANDING_DEFAULT.lop.heightMm), LOP_HEIGHT_MIN, LOP_HEIGHT_MAX)),
    },
    indicator: oneOf(p.indicator, LANDING_INDICATORS, "NONE"),
    wallOptionId: idOr(p.wallOptionId),
  };
}

/** The v2 design fields, cleaned; a field the input does not carry stays absent. */
export function normalizeProDesign(layout: Partial<CabinLayout>, dims: Dimensions): Pick<ProLayoutFields, (typeof PRO_DESIGN_KEYS)[number]> {
  const out: Pick<ProLayoutFields, (typeof PRO_DESIGN_KEYS)[number]> = {};
  if (layout.mirrorStyle !== undefined) out.mirrorStyle = normalizeMirrorStyle(layout.mirrorStyle);
  if (layout.handrailStyle !== undefined) out.handrailStyle = normalizeHandrailStyle(layout.handrailStyle);
  if (layout.ceiling !== undefined) out.ceiling = normalizeCeiling(layout.ceiling);
  if (layout.floor !== undefined) out.floor = normalizeFloor(layout.floor);
  if (layout.carDoor !== undefined) out.carDoor = normalizeCarDoor(layout.carDoor, dims.heightMm);
  if (layout.corners !== undefined) out.corners = normalizeCorners(layout.corners);
  if (layout.landing !== undefined) out.landing = normalizeLanding(layout.landing);
  return out;
}

/** Whether any v2 design field carries a choice. */
export function hasProDesignChoices(layout: Partial<CabinLayout>): boolean {
  return PRO_DESIGN_KEYS.some((k) => !!layout[k]);
}

/** A wall treatment's v2 parts (panels, mid-rail), cleaned. */
export function normalizeWallPro(raw: Partial<WallTreatment>, wallLength: number, heightMm: number): Pick<WallTreatment, "panels" | "rail"> {
  const out: Pick<WallTreatment, "panels" | "rail"> = {};
  const panels = normalizePanels(raw.panels, wallLength);
  const rail = normalizeRail(raw.rail, heightMm);
  if (panels) out.panels = panels;
  if (rail) out.rail = rail;
  return out;
}

/* ------------------------------------------------------------------ rules */

const W_AR: Record<WallId, string> = { FRONT: "الأمامي", BACK: "الخلفي", LEFT: "الأيسر", RIGHT: "الأيمن" };
const W_EN: Record<WallId, string> = { FRONT: "front", BACK: "back", LEFT: "left", RIGHT: "right" };

/** The fix patch that replaces feature panel `i` (null removes it), in whichever field the layout uses. */
export function featurePanelPatch(layout: CabinLayout, i: number, next: FeaturePanelPlacement | null): Partial<CabinLayout> {
  if (layout.featurePanels === undefined && i === 0) return { featurePanel: next };
  const list = [...featurePanelsOf(layout)];
  if (next) list[i] = next;
  else list.splice(i, 1);
  return { featurePanels: list };
}

/** The fix patch that replaces mirror `i` (0 = the first; null removes it). */
export function mirrorPatch(layout: CabinLayout, i: number, next: MirrorPlacement | null): Partial<CabinLayout> {
  if (i === 0) return { mirror: next };
  const list = [...(layout.extraMirrors ?? [])];
  if (next) list[i - 1] = next;
  else list.splice(i - 1, 1);
  return { extraMirrors: list };
}

/**
 * The v2 rules (walls' panels and rails, feature panels, mirrors' shape,
 * handrail wrap, ceiling, floor, car door, landing and their finishes). The
 * placement of each mirror and feature panel against doors, the panel and
 * glass walls is checked in layout.ts, for every one of them.
 */
export function validatePro(layout: CabinLayout, ctx: LayoutContext): LayoutIssue[] {
  const issues: LayoutIssue[] = [];
  const h = ctx.dimensions.heightMm;
  const knownWall = ctx.wallOptionIds ? new Set(ctx.wallOptionIds) : null;
  const knownFloor = ctx.floorOptionIds ? new Set(ctx.floorOptionIds) : null;
  const badWall = (id: string | null | undefined) => !!id && !!knownWall && !knownWall.has(id);
  const badFloor = (id: string | null | undefined) => !!id && !!knownFloor && !knownFloor.has(id);
  const finishGone = (code: string, element: LayoutIssue["element"], ar: string, en: string, fix: Partial<CabinLayout>, wall?: WallId) =>
    issues.push({
      level: "error",
      code,
      element,
      ...(wall ? { wall } : {}),
      message: { ar: `${ar} غير متاح حاليًا.`, en: `The ${en} is no longer offered.` },
      fix,
    });

  /* walls: panels, mid-rail */
  for (const wall of WALLS) {
    const tr = layout.walls?.[wall];
    if (!tr) continue;
    const len = wallLengthMm(wall, ctx.dimensions);
    const patchWall = (next: WallTreatment): Partial<CabinLayout> => ({ walls: { ...layout.walls, [wall]: next } });
    const p = tr.panels;
    if (p) {
      if (tr.glass) {
        issues.push({
          level: "warning",
          code: "PANELS_ON_GLASS",
          element: "WALL",
          wall,
          message: {
            ar: `لن يظهر تقسيم الألواح على الجدار ${W_AR[wall]} لأنه زجاجي.`,
            en: `Panel joints on the ${W_EN[wall]} wall are ignored — it is glass.`,
          },
          fix: patchWall({ ...tr, panels: null }),
        });
      }
      const badCount = !(p.count >= PANELS_MIN && p.count <= PANELS_MAX);
      const badWidth = p.widthMm != null && !(p.widthMm >= PANEL_WIDTH_MIN && p.widthMm <= PANEL_WIDTH_MAX);
      if (badCount || badWidth) {
        issues.push({
          level: "error",
          code: "PANELS_RANGE",
          element: "WALL",
          wall,
          message: {
            ar: `عدد الألواح من ${PANELS_MIN} إلى ${PANELS_MAX}، وعرض اللوح من ${PANEL_WIDTH_MIN} إلى ${PANEL_WIDTH_MAX} مم.`,
            en: `Use ${PANELS_MIN}–${PANELS_MAX} panels, each ${PANEL_WIDTH_MIN}–${PANEL_WIDTH_MAX} mm wide.`,
          },
          fix: patchWall({ ...tr, panels: normalizePanels(p, len) }),
        });
      } else if (!tr.glass && len / panelCount(p, len) > PANEL_SHEET_MAX_MM) {
        const count = Math.min(PANELS_MAX, Math.ceil(len / PANEL_SHEET_MAX_MM));
        issues.push({
          level: "warning",
          code: "PANELS_WIDE",
          element: "WALL",
          wall,
          message: {
            ar: `ألواح الجدار ${W_AR[wall]} أعرض من ${PANEL_SHEET_MAX_MM} مم (عرض اللوح الخام) — زِد العدد إلى ${count}.`,
            en: `Panels on the ${W_EN[wall]} wall are wider than a ${PANEL_SHEET_MAX_MM} mm sheet — use ${count}.`,
          },
          fix: patchWall({ ...tr, panels: { ...p, count, widthMm: null } }),
        });
      }
      if (badWall(p.jointOptionId))
        finishGone("PANEL_JOINT_FINISH_UNKNOWN", "WALL", `تشطيب فواصل ألواح الجدار ${W_AR[wall]}`, `${W_EN[wall]} wall's joint finish`, patchWall({ ...tr, panels: { ...p, jointOptionId: null } }), wall);
    }
    const rail = tr.rail;
    if (rail) {
      if (rail.heightMm < RAIL_MARGIN_MM || rail.heightMm > h - RAIL_MARGIN_MM) {
        issues.push({
          level: "error",
          code: "RAIL_HEIGHT",
          element: "WALL",
          wall,
          message: {
            ar: `يجب أن يكون الشريط الأفقي على الجدار ${W_AR[wall]} بين ${RAIL_MARGIN_MM} و${h - RAIL_MARGIN_MM} مم.`,
            en: `The mid-rail on the ${W_EN[wall]} wall must sit ${RAIL_MARGIN_MM}–${h - RAIL_MARGIN_MM} mm from the floor.`,
          },
          fix: patchWall({ ...tr, rail: { ...rail, heightMm: r(clamp(rail.heightMm, RAIL_MARGIN_MM, h - RAIL_MARGIN_MM)) } }),
        });
      } else if (layout.handrail.walls.includes(wall) && Math.abs(rail.heightMm - layout.handrail.heightMm) < 80 + rail.sizeMm / 2) {
        issues.push({
          level: "warning",
          code: "RAIL_AT_HANDRAIL",
          element: "WALL",
          wall,
          message: {
            ar: `الشريط الأفقي على الجدار ${W_AR[wall]} ملاصق للدرابزين — أنزِله قليلًا.`,
            en: `The mid-rail on the ${W_EN[wall]} wall runs into the handrail — lower it.`,
          },
          fix: patchWall({ ...tr, rail: { ...rail, heightMm: Math.max(RAIL_MARGIN_MM, layout.handrail.heightMm - 200) } }),
        });
      }
      if (badWall(rail.optionId))
        finishGone("RAIL_FINISH_UNKNOWN", "WALL", `تشطيب الشريط الأفقي للجدار ${W_AR[wall]}`, `${W_EN[wall]} wall's mid-rail finish`, patchWall({ ...tr, rail: { ...rail, optionId: null } }), wall);
    }
  }

  /* feature panels: count, height, overlaps, finishes (door / panel / glass in layout.ts) */
  const panels = featurePanelsOf(layout);
  if (panels.length > FEATURE_PANELS_MAX) {
    issues.push({
      level: "error",
      code: "FEATURE_PANELS_MAX",
      element: "FEATURE_PANEL",
      message: { ar: `أقصى عدد للوحات الديكور ${FEATURE_PANELS_MAX}.`, en: `At most ${FEATURE_PANELS_MAX} feature panels.` },
      fix: { featurePanels: panels.slice(0, FEATURE_PANELS_MAX), featurePanel: null },
    });
  }
  panels.forEach((p, i) => {
    const [bottom, top] = panelBand(p, layout, h);
    const tooTall = (p.bottomMm != null && p.bottomMm < 0) || (p.heightMm != null && (p.bottomMm ?? layout.skirtingMm) + p.heightMm > h);
    if (tooTall || top - bottom < 200) {
      issues.push({
        level: "error",
        code: "PANEL_HEIGHT",
        element: "FEATURE_PANEL",
        message: { ar: "لوحة الديكور أعلى من الكابينة أو قصيرة جدًا.", en: "A feature panel is taller than the car, or too short." },
        fix: featurePanelPatch(layout, i, { ...p, bottomMm: null, heightMm: null }),
      });
    }
    const span: Span = [p.offsetMm, p.offsetMm + p.widthMm];
    for (let j = 0; j < i; j++) {
      const q = panels[j];
      if (q.wall !== p.wall || !overlaps(span, [q.offsetMm, q.offsetMm + q.widthMm]) || !overlaps([bottom, top], panelBand(q, layout, h))) continue;
      const moved = reseatAmong(p, [bottom, top], ctx, layout, { panel: i });
      issues.push({
        level: "error",
        code: "PANELS_OVERLAP",
        element: "FEATURE_PANEL",
        message: { ar: "لوحتا ديكور متداخلتان على الجدار نفسه.", en: "Two feature panels overlap on one wall." },
        fix: featurePanelPatch(layout, i, moved),
      });
      break;
    }
    if (badWall(p.optionId))
      finishGone("PANEL_FINISH_UNKNOWN", "FEATURE_PANEL", "تشطيب لوحة الديكور", "feature panel's finish", featurePanelPatch(layout, i, { ...p, optionId: null }));
  });

  /* mirrors: how many, overlap, shape */
  const mirrors = mirrorsOf(layout);
  if ((layout.extraMirrors?.length ?? 0) > MIRRORS_MAX - 1) {
    issues.push({
      level: "error",
      code: "MIRRORS_MAX",
      element: "MIRROR",
      message: { ar: `أقصى عدد للمرايا ${MIRRORS_MAX}.`, en: `At most ${MIRRORS_MAX} mirrors.` },
      fix: { extraMirrors: (layout.extraMirrors ?? []).slice(0, MIRRORS_MAX - 1) },
    });
  }
  if (mirrors.length === 2) {
    const [a, b] = mirrors;
    if (
      a.wall === b.wall &&
      overlaps([a.offsetMm, a.offsetMm + a.widthMm], [b.offsetMm, b.offsetMm + b.widthMm]) &&
      overlaps([a.bottomMm, a.bottomMm + a.heightMm], [b.bottomMm, b.bottomMm + b.heightMm])
    ) {
      const moved = reseatAmong(b, [b.bottomMm, b.bottomMm + b.heightMm], ctx, layout, { mirror: 1 });
      issues.push({
        level: "error",
        code: "MIRRORS_OVERLAP",
        element: "MIRROR",
        message: { ar: "المرآتان متداخلتان.", en: "The two mirrors overlap." },
        fix: mirrorPatch(layout, 1, moved),
      });
    }
  }
  const style = layout.mirrorStyle;
  if (style && mirrors.length) {
    mirrors.forEach((m, i) => {
      const limit = Math.floor(Math.min(m.widthMm, m.heightMm) / 2);
      if (style.shape === "ROUNDED" && style.radiusMm > limit) {
        issues.push({
          level: "error",
          code: "MIRROR_RADIUS",
          element: "MIRROR",
          message: {
            ar: `استدارة أركان المرآة أكبر من نصف ضلعها — الحد الأقصى ${limit} مم.`,
            en: `The mirror's corner radius is more than half its side — ${limit} mm at most.`,
          },
          fix: { mirrorStyle: { ...style, radiusMm: limit } },
        });
      }
      if (style.shape === "ARCH" && m.heightMm < m.widthMm / 2 + 200) {
        const heightMm = Math.min(h - m.bottomMm, r(m.widthMm / 2 + 200));
        issues.push({
          level: "error",
          code: "MIRROR_ARCH",
          element: "MIRROR",
          message: {
            ar: "يجب أن تكون المرآة المقوّسة أطول من نصف عرضها بـ 200 مم على الأقل.",
            en: "An arched mirror must be at least half its width + 200 mm tall.",
          },
          fix: mirrorPatch(layout, i, heightMm >= m.widthMm / 2 + 200 ? { ...m, heightMm } : { ...m, widthMm: Math.max(200, 2 * (m.heightMm - 200)) }),
        });
      }
      if (style.shape === "FULL_HEIGHT") {
        const want = fullHeightMirror(m, layout, h);
        if (Math.abs(want.bottomMm - m.bottomMm) > 20 || Math.abs(want.heightMm - m.heightMm) > 20) {
          issues.push({
            level: "warning",
            code: "MIRROR_FULL_HEIGHT",
            element: "MIRROR",
            message: { ar: "المرآة \"بطول الجدار\" لا تصل إلى الأرض والسقف.", en: "The full-height mirror stops short of the floor or the ceiling." },
            fix: mirrorPatch(layout, i, want),
          });
        }
      }
    });
  }

  /* handrail */
  const hs = layout.handrailStyle;
  if (hs?.wrapCorners && layout.handrail.walls.length && !handrailWrapCorners(layout, ctx).length) {
    issues.push({
      level: "warning",
      code: "HANDRAIL_WRAP",
      element: "HANDRAIL",
      message: {
        ar: "لا يوجد ركن يلتف فيه الدرابزين — يلزم درابزين على جدارين متجاورين دون باب في الركن.",
        en: "No corner to wrap — the rail needs two adjacent walls with no door at their corner.",
      },
      fix: { handrailStyle: { ...hs, wrapCorners: false } },
    });
  }
  if (hs && badWall(hs.optionId)) finishGone("HANDRAIL_FINISH_UNKNOWN", "HANDRAIL", "تشطيب الدرابزين", "handrail finish", { handrailStyle: { ...hs, optionId: null } });

  /* ceiling */
  const c = layout.ceiling;
  if (c) {
    const maxDrop = maxCeilingDrop(ctx.doors, h);
    if (c.dropMm > maxDrop) {
      issues.push({
        level: "error",
        code: "CEILING_DROP",
        element: "CEILING",
        message: {
          ar: `السقف المعلّق منخفض ${c.dropMm} مم ويصطدم بالأبواب — أقصى انخفاض ${maxDrop} مم.`,
          en: `A ${c.dropMm} mm ceiling drop hits the door heads — ${maxDrop} mm at most.`,
        },
        fix: { ceiling: { ...c, dropMm: maxDrop } },
      });
    } else if (c.dropMm > 0 && h - c.dropMm < CLEAR_HEIGHT_MIN_MM) {
      issues.push({
        level: "warning",
        code: "CEILING_LOW",
        element: "CEILING",
        message: {
          ar: `الارتفاع الصافي تحت السقف ${h - c.dropMm} مم — أقل من ${CLEAR_HEIGHT_MIN_MM} مم المعتادة.`,
          en: `Clear height under the ceiling is ${h - c.dropMm} mm — below the usual ${CLEAR_HEIGHT_MIN_MM} mm.`,
        },
        fix: { ceiling: { ...c, dropMm: Math.max(0, h - CLEAR_HEIGHT_MIN_MM) } },
      });
    }
    if (badWall(c.frameOptionId)) finishGone("CEILING_FRAME_FINISH_UNKNOWN", "CEILING", "تشطيب إطار السقف", "ceiling frame finish", { ceiling: { ...c, frameOptionId: null } });
  }

  /* floor */
  const f = layout.floor;
  if (f) {
    const maxBorder = Math.floor(Math.min(ctx.dimensions.widthMm, ctx.dimensions.depthMm) / 4);
    if (f.borderMm > maxBorder) {
      issues.push({
        level: "error",
        code: "FLOOR_BORDER",
        element: "FLOOR",
        message: { ar: `إطار الأرضية عريض جدًا — الحد الأقصى ${maxBorder} مم.`, en: `The floor border is too wide — ${maxBorder} mm at most.` },
        fix: { floor: { ...f, borderMm: maxBorder } },
      });
    }
    if (badFloor(f.borderOptionId)) finishGone("FLOOR_BORDER_FINISH_UNKNOWN", "FLOOR", "تشطيب إطار الأرضية", "floor border finish", { floor: { ...f, borderOptionId: null } });
    if (badWall(f.sillOptionId)) finishGone("SILL_FINISH_UNKNOWN", "FLOOR", "تشطيب عتبة الباب", "sill finish", { floor: { ...f, sillOptionId: null } });
  }

  /* car door */
  const d = layout.carDoor;
  if (d) {
    const v = d.vision;
    if (v) {
      const maxW = visionMaxWidth(ctx.doors);
      const maxTop = visionMaxTop(ctx.doors, h);
      if (v.widthMm > maxW || v.bottomMm + v.heightMm > maxTop) {
        const widthMm = Math.min(v.widthMm, maxW);
        const heightMm = Math.max(VISION_MIN_H, Math.min(v.heightMm, maxTop - v.bottomMm));
        const bottomMm = Math.min(v.bottomMm, maxTop - heightMm);
        issues.push({
          level: "error",
          code: "VISION_SIZE",
          element: "DOOR",
          message: {
            ar: `نافذة الباب أكبر من ضلفة الباب — أقصى عرض ${maxW} مم وأعلى نقطة ${maxTop} مم.`,
            en: `The door's vision panel is bigger than a leaf — ${maxW} mm wide and ${maxTop} mm high at most.`,
          },
          fix: { carDoor: { ...d, vision: { widthMm, heightMm, bottomMm } } },
        });
      }
    }
    if (badWall(d.frameOptionId)) finishGone("DOOR_FRAME_FINISH_UNKNOWN", "DOOR", "تشطيب إطار الباب", "door frame finish", { carDoor: { ...d, frameOptionId: null } });
  }

  /* corners */
  const k = layout.corners;
  if (k && badWall(k.optionId)) finishGone("CORNER_FINISH_UNKNOWN", "WALL", "تشطيب زوايا الكابينة", "corner trim finish", { corners: { ...k, optionId: null } });

  /* landing */
  const l = layout.landing;
  if (l) {
    if (l.indicator === "DISPLAY" && l.frame === "NARROW") {
      issues.push({
        level: "warning",
        code: "LANDING_DISPLAY_NARROW",
        element: "LANDING",
        message: {
          ar: "شاشة الدور تحتاج إلى إطار عريض أو بوابة فوق الباب.",
          en: "A floor display needs the wide or portal frame above the door.",
        },
        fix: { landing: { ...l, frame: "WIDE" } },
      });
    }
    if (badWall(l.frameOptionId)) finishGone("LANDING_FRAME_FINISH_UNKNOWN", "LANDING", "تشطيب إطار باب الدور", "landing frame finish", { landing: { ...l, frameOptionId: null } });
    if (badWall(l.wallOptionId)) finishGone("LANDING_WALL_FINISH_UNKNOWN", "LANDING", "تشطيب جدار الدور", "landing wall finish", { landing: { ...l, wallOptionId: null } });
  }
  return issues;
}

/** A mirror stretched floor (skirting) to ceiling, as the FULL_HEIGHT shape builds it. */
export function fullHeightMirror(m: MirrorPlacement, layout: Pick<CabinLayout, "skirtingMm">, heightMm: number): MirrorPlacement {
  const bottomMm = Math.max(layout.skirtingMm, 50);
  return { ...m, bottomMm, heightMm: heightMm - bottomMm - 50 };
}

/** Which fixture is being moved (it never has to keep clear of itself). */
export interface FixtureSelf {
  mirror?: number;
  panel?: number;
}

/**
 * Re-seat a mirror or feature panel into the widest free run of its own wall
 * (or the next solid wall without a door): clear of doors, the control panel
 * and every other mirror and feature panel whose height band it would meet.
 * Null when no wall has 300 mm to spare.
 */
export function reseatAmong<T extends { wall: WallId; offsetMm: number; widthMm: number }>(
  p: T,
  band: Span,
  ctx: LayoutContext,
  layout: CabinLayout,
  self: FixtureSelf,
): T | null {
  const h = ctx.dimensions.heightMm;
  const others = [
    ...mirrorsOf(layout)
      .map((m, i) => ({ i, wall: m.wall, span: [m.offsetMm, m.offsetMm + m.widthMm] as Span, band: [m.bottomMm, m.bottomMm + m.heightMm] as Span, kind: "mirror" }))
      .filter((o) => o.i !== self.mirror),
    ...featurePanelsOf(layout)
      .map((q, i) => ({ i, wall: q.wall, span: [q.offsetMm, q.offsetMm + q.widthMm] as Span, band: panelBand(q, layout, h), kind: "panel" }))
      .filter((o) => o.i !== self.panel),
  ];
  const avoid = ctx.avoidWalls ?? [];
  const withDoor = new Set(ctx.doors.map((d) => d.wall));
  const walls = [p.wall, ...(["BACK", "LEFT", "RIGHT", "FRONT"] as WallId[]).filter((w) => w !== p.wall && !withDoor.has(w))].filter((w) => !avoid.includes(w));
  for (const wall of walls) {
    let runs = freeRuns(wall, band, ctx);
    for (const o of others) {
      if (o.wall !== wall || !overlaps(o.band, band)) continue;
      const [a, b] = [o.span[0] - CLEARANCE_MM, o.span[1] + CLEARANCE_MM];
      runs = runs.flatMap(([x, y]): Span[] => (y <= a || x >= b ? [[x, y]] : ([[x, a], [b, y]] as Span[]).filter(([s, e]) => e - s > 0)));
    }
    const run = runs.reduce<Span | null>((best, r0) => (!best || r0[1] - r0[0] > best[1] - best[0] ? r0 : best), null);
    if (!run || run[1] - run[0] < 300) continue;
    const width = Math.min(p.widthMm, run[1] - run[0]);
    return { ...p, wall, widthMm: Math.round(width), offsetMm: Math.round((run[0] + run[1] - width) / 2) };
  }
  return null;
}

/** Spans the control panel / doors take at a band (exported for the panels UI). */
export function blockedAt(wall: WallId, band: Span, ctx: LayoutContext): Span[] {
  const out: Span[] = [];
  for (const d of doorSpans(wall, ctx.doors)) if (band[0] < d.top) out.push(d.span);
  const c = copSpan(wall, ctx.cop);
  if (c && overlaps(band, COP_BAND)) out.push(c);
  return out;
}
