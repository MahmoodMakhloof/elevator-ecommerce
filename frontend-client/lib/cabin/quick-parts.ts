/**
 * Editing on the cabin itself, the pure half: which parts can be tapped, where their edit points sit, and where
 * a dragged fixture lands. Keys are the 3D view's own (`pickKeyOf`): `WALL:BACK`, `DOOR:<id>`, `FLOOR`, `MIRROR`…
 */
import { COP_WIDTH_MM, wallLengthMm, WALLS, type CopPlacement, type Dimensions, type DoorPlacement, type WallId } from "./geometry";
import type { CabinLayout } from "./layout";
import { featurePanelsOf, mirrorsOf, panelBand } from "./layout-pro";

/** Parts that slide along their wall under a finger. */
export const isDraggable = (key: string | null | undefined): boolean => !!key && (key.startsWith("DOOR:") || key === "COP" || key === "MIRROR" || key === "FEATURE_PANEL");

export interface QuickDesign {
  dimensions: Dimensions;
  doors: DoorPlacement[];
  cop: CopPlacement | null;
  /** The layout as drawn: only fixtures the design includes. */
  layout: CabinLayout;
}

export interface EditPoint {
  key: string;
  /** The wall it belongs to (hidden while that wall is see-through), or null for the floor and ceiling. */
  wall: WallId | null;
  /** Metres in the cabin's space: floor at y = 0, centred on x and z, FRONT towards +z. */
  at: [number, number, number];
}

/** A spot on the inside of a wall: `alongMm` runs from the plan's left (FRONT/BACK) or back (LEFT/RIGHT). */
export function wallPoint(wall: WallId, alongMm: number, yMm: number, d: Dimensions): [number, number, number] {
  const w = d.widthMm / 2000;
  const l = d.depthMm / 2000;
  const a = alongMm / 1000;
  const y = yMm / 1000;
  if (wall === "FRONT") return [-w + a, y, l];
  if (wall === "BACK") return [-w + a, y, -l];
  if (wall === "LEFT") return [-w, y, -l + a];
  return [w, y, -l + a];
}

const COP_CENTRE_MM = 1150;

/** One point per part, placed so that two parts on one wall never share a spot. */
export function editPoints({ dimensions: d, doors, cop, layout }: QuickDesign): EditPoint[] {
  const h = d.heightMm;
  const out: EditPoint[] = [
    { key: "CEILING", wall: null, at: [0, h / 1000, 0] },
    { key: "FLOOR", wall: null, at: [0, 0, 0] },
  ];
  for (const wall of WALLS) {
    // A door wall is mostly opening: its strip above the door still takes a tap.
    const y = doors.some((x) => x.wall === wall) ? h - 90 : h * 0.84;
    out.push({ key: `WALL:${wall}`, wall, at: wallPoint(wall, wallLengthMm(wall, d) / 2, y, d) });
  }
  for (const door of doors) out.push({ key: `DOOR:${door.id}`, wall: door.wall, at: wallPoint(door.wall, door.offsetMm + door.widthMm / 2, Math.min(door.heightMm ?? 2100, h - 100) * 0.45, d) });
  if (cop) out.push({ key: "COP", wall: cop.wall, at: wallPoint(cop.wall, cop.offsetMm + COP_WIDTH_MM / 2, COP_CENTRE_MM, d) });
  const mirror = mirrorsOf(layout)[0];
  if (mirror) out.push({ key: "MIRROR", wall: mirror.wall, at: wallPoint(mirror.wall, mirror.offsetMm + mirror.widthMm / 2, Math.min(mirror.bottomMm + mirror.heightMm * 0.5, h * 0.66), d) });
  const panel = featurePanelsOf(layout)[0];
  if (panel) {
    const band = panelBand(panel, layout, h);
    out.push({ key: "FEATURE_PANEL", wall: panel.wall, at: wallPoint(panel.wall, panel.offsetMm + panel.widthMm / 2, (band[0] + band[1]) * 0.36, d) });
  }
  const rail = layout.handrail.walls[0];
  if (rail) out.push({ key: "HANDRAIL", wall: rail, at: wallPoint(rail, wallLengthMm(rail, d) * 0.22, layout.handrail.heightMm, d) });
  return out;
}

/** Which mirror or panel of several a finger took: the one on that wall under it, else the nearest. */
export function grabbedIndex(items: Array<{ wall: WallId; offsetMm: number; widthMm: number }>, wall: WallId, alongMm: number): number {
  let best = -1;
  let distance = Infinity;
  items.forEach((p, i) => {
    if (p.wall !== wall) return;
    const gap = Math.max(p.offsetMm - alongMm, alongMm - (p.offsetMm + p.widthMm), 0);
    if (gap < distance) [best, distance] = [i, gap];
  });
  return best;
}

/** Within this of the wall's middle a dragged part settles on it. */
export const SNAP_MM = 35;

/** Where a dragged part's start lands: kept on the wall, and drawn to its middle. */
export function dragOffset(offsetMm: number, widthMm: number, lengthMm: number): number {
  const max = Math.max(0, lengthMm - widthMm);
  const middle = max / 2;
  const kept = Math.min(Math.max(offsetMm, 0), max);
  return Math.round(Math.abs(kept - middle) <= SNAP_MM ? middle : kept);
}

/** The desktop quick editor's card (the tallest one: a door's). */
const CARD = { width: 284, height: 480 };

/**
 * Where the card goes: at the tapped side of the cabin, beside it rather than on it, clear of the canvas's own
 * bars. `startRight`: right to left, where the walk-in, photo and AR buttons sit at the top right.
 */
export function quickCardAt(tap: { x: number; y: number }, canvas: { width: number; height: number }, startRight: boolean): { x: number; y: number } {
  const { width, height } = CARD;
  const middle = canvas.width / 2;
  // The framed cabin is a little over half as wide as the canvas is tall.
  const clear = canvas.height * 0.27 + 16;
  const right = tap.x >= middle;
  const x = right ? Math.min(middle + clear, canvas.width - width - 12) : Math.max(middle - clear - width, 12);
  const top = right === startRight ? 104 : 56;
  return { x: Math.round(Math.max(12, x)), y: Math.round(Math.max(top, Math.min(tap.y - height / 2, canvas.height - height - 56))) };
}
