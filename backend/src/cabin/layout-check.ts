/**
 * Server-side check of a design's fixture layout (handrails, mirror, feature
 * panel), run when a design becomes an order: the layout is frozen onto the
 * order and the factory builds from it, so a crafted request must not be able
 * to freeze one that cannot be built.
 *
 * Also covers the per-wall treatment (glass walls, two-tone splits) of design
 * control v1.
 *
 * Mirrors the error-level rules of frontend-client/lib/cabin/layout.ts
 * (`validateLayout`) with the same clearances, so a layout the studio accepts
 * always passes here. Warnings (handrail height, tall skirting) are the
 * customer's choice and are not checked. Drafts are never checked: a customer
 * may save a work in progress.
 */
import { COP_WIDTH_MM, type CopPlacement } from './cop-placement';

/** Kept between a fixture and a door jamb or the control panel. */
export const LAYOUT_CLEARANCE_MM = 80;
/** The control panel occupies roughly this height band on its wall. */
export const COP_BAND: Span = [800, 1800];
/** A handrail shorter than this is not worth fitting. */
export const MIN_RAIL_MM = 300;
/** A door without a stored height is drawn this tall. */
const DEFAULT_DOOR_HEIGHT_MM = 2100;

type Span = [number, number];

interface Door {
  wall: string;
  offsetMm: number;
  widthMm: number;
  heightMm?: number;
}

interface Placed {
  wall: string;
  offsetMm: number;
  widthMm: number;
}

export interface WallTreatmentInput {
  optionId?: string | null;
  split?: { heightMm: number; lowerOptionId?: string | null } | null;
  glass?: boolean;
}

export interface LayoutInput {
  handrail?: { walls?: string[]; heightMm?: number } | null;
  mirror?: (Placed & { bottomMm: number; heightMm: number }) | null;
  featurePanel?: (Placed & { optionId?: string | null; led?: boolean }) | null;
  skirtingMm?: number;
  /** Per-wall treatment; a missing wall is the main wall finish, no split. */
  walls?: Partial<Record<string, WallTreatmentInput | null>> | null;
  lighting?: { temperature: string; brightness: number; cove: boolean } | null;
  cop?: { buttons: string; display: string; braille: boolean } | null;
  doorFinishOptionId?: string | null;
  skirtingOptionId?: string | null;
}

/** A two-tone line keeps at least this much wall below and above it. */
export const SPLIT_MARGIN_MM = 300;
const WALL_ORDER = ['FRONT', 'BACK', 'LEFT', 'RIGHT'];

export interface LayoutDesign {
  widthMm: number;
  depthMm: number;
  heightMm: number;
  doorPlacements: Door[];
  /** Only a panel the customer placed is checked, as in the studio. */
  copPlacement: CopPlacement | null;
}

const overlaps = (a: Span, b: Span, gap = 0) => a[0] < b[1] + gap && b[0] < a[1] + gap;
const wallLength = (wall: string, d: LayoutDesign) => (wall === 'FRONT' || wall === 'BACK' ? d.widthMm : d.depthMm);

const doorSpans = (wall: string, d: LayoutDesign) =>
  d.doorPlacements
    .filter((door) => door.wall === wall)
    .map((door) => ({ span: [door.offsetMm, door.offsetMm + door.widthMm] as Span, top: door.heightMm ?? DEFAULT_DOOR_HEIGHT_MM }));

const copSpan = (wall: string, d: LayoutDesign): Span | null =>
  d.copPlacement && d.copPlacement.wall === wall ? [d.copPlacement.offsetMm, d.copPlacement.offsetMm + COP_WIDTH_MM] : null;

/** Stretches of a wall free at a height band, around doors and the panel (as the studio computes them). */
function freeRuns(wall: string, band: Span, d: LayoutDesign): Span[] {
  const c = LAYOUT_CLEARANCE_MM;
  const blocked: Span[] = [];
  for (const door of doorSpans(wall, d)) if (band[0] < door.top) blocked.push([door.span[0] - c, door.span[1] + c]);
  const cop = copSpan(wall, d);
  if (cop && overlaps(band, COP_BAND)) blocked.push([cop[0] - c, cop[1] + c]);
  blocked.sort((a, b) => a[0] - b[0]);
  const runs: Span[] = [];
  let cursor = c;
  for (const [a, b] of blocked) {
    if (a > cursor) runs.push([cursor, a]);
    cursor = Math.max(cursor, b);
  }
  const len = wallLength(wall, d);
  if (len - c > cursor) runs.push([cursor, len - c]);
  return runs;
}

const WALL_NAME: Record<string, string> = { FRONT: 'front', BACK: 'back', LEFT: 'left', RIGHT: 'right' };

/** Why this layout cannot be built in this car, or null. */
export function layoutProblem(layout: LayoutInput | null | undefined, d: LayoutDesign): string | null {
  if (!layout) return null; // Montra's recommended placement

  const wallProblem = wallsProblem(layout, d);
  if (wallProblem) return wallProblem;

  const fits = (p: Placed) => p.offsetMm >= 0 && p.offsetMm + p.widthMm <= wallLength(p.wall, d);

  const rail = layout.handrail;
  if (rail?.walls?.length && rail.heightMm != null) {
    const band: Span = [rail.heightMm - 40, rail.heightMm + 40];
    for (const wall of rail.walls) {
      if (!freeRuns(wall, band, d).some(([a, b]) => b - a >= MIN_RAIL_MM))
        return `No room for a handrail on the ${WALL_NAME[wall] ?? wall} wall — a door or the control panel is in the way`;
    }
  }

  const m = layout.mirror;
  if (m) {
    if (!fits(m)) return `The mirror does not fit on the ${WALL_NAME[m.wall] ?? m.wall} wall`;
    if (m.bottomMm + m.heightMm > d.heightMm) return 'The mirror is taller than the cabin';
    const span: Span = [m.offsetMm, m.offsetMm + m.widthMm];
    const band: Span = [m.bottomMm, m.bottomMm + m.heightMm];
    if (doorSpans(m.wall, d).some((door) => overlaps(span, door.span, LAYOUT_CLEARANCE_MM) && band[0] < door.top))
      return 'The mirror covers a door opening';
    const cop = copSpan(m.wall, d);
    if (cop && overlaps(span, cop, LAYOUT_CLEARANCE_MM) && overlaps(band, COP_BAND)) return 'The mirror covers the control panel';
    const fp = layout.featurePanel;
    if (fp && fp.wall === m.wall && overlaps(span, [fp.offsetMm, fp.offsetMm + fp.widthMm]))
      return 'The mirror overlaps the feature panel';
  }

  const fp = layout.featurePanel;
  if (fp) {
    if (!fits(fp)) return `The feature panel does not fit on the ${WALL_NAME[fp.wall] ?? fp.wall} wall`;
    const span: Span = [fp.offsetMm, fp.offsetMm + fp.widthMm];
    // Full height: it can never cross a door or the panel, at any height.
    if (doorSpans(fp.wall, d).some((door) => overlaps(span, door.span, LAYOUT_CLEARANCE_MM)))
      return 'The feature panel crosses a door opening';
    const cop = copSpan(fp.wall, d);
    if (cop && overlaps(span, cop, LAYOUT_CLEARANCE_MM)) return 'The feature panel covers the control panel';
  }
  return null;
}

/**
 * Per-wall rules: a glass wall carries no door, control panel, mirror or
 * feature panel (a handrail on its frame is fine), and a two-tone line stays
 * 300 mm clear of the floor and the ceiling. A glass wall's finish and split
 * are ignored, so its split is not checked.
 */
function wallsProblem(layout: LayoutInput, d: LayoutDesign): string | null {
  const walls = layout.walls;
  if (!walls || typeof walls !== 'object') return null;
  for (const wall of WALL_ORDER) {
    const t = walls[wall];
    if (!t) continue;
    const name = WALL_NAME[wall];
    if (t.glass) {
      if (d.doorPlacements.some((door) => door.wall === wall))
        return `The ${name} wall cannot be glass — it has a door`;
      if (d.copPlacement?.wall === wall) return `The ${name} wall cannot be glass — the control panel is on it`;
      if (layout.mirror?.wall === wall) return `The mirror cannot go on the glass ${name} wall`;
      if (layout.featurePanel?.wall === wall) return `The feature panel cannot go on the glass ${name} wall`;
      continue;
    }
    const split = t.split;
    if (split && typeof split.heightMm === 'number') {
      const max = d.heightMm - SPLIT_MARGIN_MM;
      if (split.heightMm < SPLIT_MARGIN_MM || split.heightMm > max)
        return `The two-tone line on the ${name} wall must be between ${SPLIT_MARGIN_MM} and ${max} mm from the floor`;
    }
  }
  return null;
}
