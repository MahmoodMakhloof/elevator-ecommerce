/**
 * The cabin's placeable fixtures — handrails, the mirror, a feature (accent)
 * panel and the skirting — and the rules that keep them buildable.
 *
 * Every fixture lives on a wall, measured like doors: `offsetMm` from the
 * wall's start corner along it (see geometry.ts), heights from the floor.
 * `validateLayout` never changes anything; it reports each problem with a
 * bilingual message and, where one exists, a `fix` (a patch to the layout that
 * moves the fixture to the nearest good spot). `recommendedLayout` is where
 * Montra would put everything for this car.
 *
 * Pure: no React, no DOM.
 */
import {
  COP_WIDTH_MM,
  WALLS,
  wallLengthMm,
  type CopPlacement,
  type Dimensions,
  type DoorPlacement,
  type WallId,
} from "./geometry";

export interface MirrorPlacement {
  wall: WallId;
  offsetMm: number;
  widthMm: number;
  bottomMm: number;
  heightMm: number;
}

export interface FeaturePanelPlacement {
  wall: WallId;
  offsetMm: number;
  widthMm: number;
  /** A finish from the wall material group; null = the walls' own finish in a contrasting tone. */
  optionId: string | null;
  /** LED strips along the panel's long edges. */
  led: boolean;
}

export interface CabinLayout {
  handrail: { walls: WallId[]; heightMm: number };
  mirror: MirrorPlacement | null;
  featurePanel: FeaturePanelPlacement | null;
  skirtingMm: number;
}

export type LayoutElement = "HANDRAIL" | "MIRROR" | "FEATURE_PANEL" | "SKIRTING";

export interface LayoutIssue {
  level: "warning" | "error";
  code: string;
  element: LayoutElement;
  message: { ar: string; en: string };
  /** Applying this patch resolves the issue (moves/resizes to a good spot). */
  fix?: Partial<CabinLayout>;
}

export interface LayoutContext {
  dimensions: Dimensions;
  doors: DoorPlacement[];
  cop: CopPlacement | null;
  /** Whether the design includes a mirror / handrail option at all. */
  hasMirror: boolean;
  hasHandrail: boolean;
}

// Recommended values (EN 81-70 accessibility guidance for handrails).
export const HANDRAIL_RECOMMENDED_MM = 900;
export const HANDRAIL_MIN_MM = 850;
export const HANDRAIL_MAX_MM = 1100;
export const SKIRTING_MAX_MM = 250;
export const SKIRTING_DEFAULT_MM = 100;
/** A handrail shorter than this is not worth fitting. */
export const MIN_RAIL_MM = 300;
/** Clearance kept between a fixture and a door jamb or the control panel. */
export const CLEARANCE_MM = 80;
/** The control panel occupies roughly this height band on its wall. */
export const COP_BAND: [number, number] = [800, 1800];

type Span = [number, number];

const overlaps = (a: Span, b: Span, gap = 0) => a[0] < b[1] + gap && b[0] < a[1] + gap;
const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), Math.max(lo, hi));

/** Spans along a wall taken by door openings (full height up to the door head). */
function doorSpans(wall: WallId, doors: DoorPlacement[]): Array<{ span: Span; top: number }> {
  return doors
    .filter((d) => d.wall === wall)
    .map((d) => ({ span: [d.offsetMm, d.offsetMm + d.widthMm] as Span, top: d.heightMm ?? 2100 }));
}

function copSpan(wall: WallId, cop: CopPlacement | null): Span | null {
  return cop && cop.wall === wall ? [cop.offsetMm, cop.offsetMm + COP_WIDTH_MM] : null;
}

/**
 * Free stretches of a wall at a given height band, around doors (whose opening
 * runs from the floor to the door head) and the control panel.
 */
export function freeRuns(wall: WallId, band: Span, ctx: LayoutContext, clearance = CLEARANCE_MM): Span[] {
  const len = wallLengthMm(wall, ctx.dimensions);
  const blocked: Span[] = [];
  for (const d of doorSpans(wall, ctx.doors)) if (band[0] < d.top) blocked.push([d.span[0] - clearance, d.span[1] + clearance]);
  const c = copSpan(wall, ctx.cop);
  if (c && overlaps(band, COP_BAND)) blocked.push([c[0] - clearance, c[1] + clearance]);
  blocked.sort((a, b) => a[0] - b[0]);
  const runs: Span[] = [];
  let cursor = clearance;
  for (const [a, b] of blocked) {
    if (a > cursor) runs.push([cursor, a]);
    cursor = Math.max(cursor, b);
  }
  if (len - clearance > cursor) runs.push([cursor, len - clearance]);
  return runs.filter(([a, b]) => b - a > 0);
}

/** The walls without a door, back first (where fixtures normally go). */
function doorlessWalls(doors: DoorPlacement[]): WallId[] {
  const withDoor = new Set(doors.map((d) => d.wall));
  return (["BACK", "LEFT", "RIGHT", "FRONT"] as WallId[]).filter((w) => !withDoor.has(w));
}

/** The widest free run on a wall for a band, or null. */
function widestRun(wall: WallId, band: Span, ctx: LayoutContext): Span | null {
  const runs = freeRuns(wall, band, ctx);
  return runs.reduce<Span | null>((best, r) => (!best || r[1] - r[0] > best[1] - best[0] ? r : best), null);
}

/** Where Montra would put each fixture for this car. */
export function recommendedLayout(ctx: LayoutContext): CabinLayout {
  const h = ctx.dimensions.heightMm;
  const free = doorlessWalls(ctx.doors);
  const railWalls = free.filter((w) => w !== "FRONT").slice(0, 1);
  let mirror: MirrorPlacement | null = null;
  const mirrorWall = free[0];
  if (ctx.hasMirror && mirrorWall) {
    // Starts just above the handrail, ends short of the ceiling.
    const band: Span = [Math.max(Math.round(h * 0.38), HANDRAIL_RECOMMENDED_MM + 60), Math.round(h * 0.88)];
    const run = widestRun(mirrorWall, band, ctx);
    if (run) {
      const width = Math.round(Math.min(run[1] - run[0], wallLengthMm(mirrorWall, ctx.dimensions) * 0.7));
      mirror = {
        wall: mirrorWall,
        widthMm: width,
        offsetMm: Math.round((run[0] + run[1] - width) / 2),
        bottomMm: band[0],
        heightMm: band[1] - band[0],
      };
    }
  }
  return {
    handrail: { walls: ctx.hasHandrail ? railWalls : [], heightMm: HANDRAIL_RECOMMENDED_MM },
    mirror,
    featurePanel: null,
    skirtingMm: SKIRTING_DEFAULT_MM,
  };
}

/** Clamp every number into physical bounds (never moves things between walls). */
export function normalizeLayout(layout: CabinLayout, dims: Dimensions): CabinLayout {
  const fit = <T extends { wall: WallId; offsetMm: number; widthMm: number }>(p: T): T => {
    const len = wallLengthMm(p.wall, dims);
    const widthMm = Math.round(clamp(p.widthMm, 200, len));
    return { ...p, widthMm, offsetMm: Math.round(clamp(p.offsetMm, 0, len - widthMm)) };
  };
  const walls = [...new Set(layout.handrail.walls.filter((w) => WALLS.includes(w)))];
  let mirror = layout.mirror ? fit(layout.mirror) : null;
  if (mirror) {
    const heightMm = Math.round(clamp(mirror.heightMm, 200, dims.heightMm));
    mirror = { ...mirror, heightMm, bottomMm: Math.round(clamp(mirror.bottomMm, 0, dims.heightMm - heightMm)) };
  }
  return {
    handrail: { walls, heightMm: Math.round(clamp(layout.handrail.heightMm, 600, 1300)) },
    mirror,
    featurePanel: layout.featurePanel ? fit(layout.featurePanel) : null,
    skirtingMm: Math.round(clamp(layout.skirtingMm, 0, SKIRTING_MAX_MM)),
  };
}

const W_AR: Record<WallId, string> = { FRONT: "الأمامي", BACK: "الخلفي", LEFT: "الأيسر", RIGHT: "الأيمن" };
const W_EN: Record<WallId, string> = { FRONT: "front", BACK: "back", LEFT: "left", RIGHT: "right" };

/** Cut `avoid` (plus clearance) out of a list of runs. */
function without(runs: Span[], avoid: Span): Span[] {
  const [a, b] = [avoid[0] - CLEARANCE_MM, avoid[1] + CLEARANCE_MM];
  return runs.flatMap(([x, y]): Span[] => (y <= a || x >= b ? [[x, y]] : ([[x, a], [b, y]] as Span[]).filter(([p, q]) => q - p > 0)));
}

/**
 * Re-seat a panel-like fixture into the widest free run of its wall (or another),
 * keeping clear of `avoid` (another fixture) on its wall.
 */
function reseat<T extends { wall: WallId; offsetMm: number; widthMm: number }>(
  p: T,
  band: Span,
  ctx: LayoutContext,
  avoid?: { wall: WallId; span: Span } | null,
): T | null {
  for (const wall of [p.wall, ...doorlessWalls(ctx.doors).filter((w) => w !== p.wall)]) {
    let runs = freeRuns(wall, band, ctx);
    if (avoid && avoid.wall === wall) runs = without(runs, avoid.span);
    const run = runs.reduce<Span | null>((best, r) => (!best || r[1] - r[0] > best[1] - best[0] ? r : best), null);
    if (!run || run[1] - run[0] < 300) continue;
    const width = Math.min(p.widthMm, run[1] - run[0]);
    return { ...p, wall, widthMm: Math.round(width), offsetMm: Math.round((run[0] + run[1] - width) / 2) };
  }
  return null;
}

/** Every problem with the layout, each with a fix when one exists. */
export function validateLayout(layout: CabinLayout, ctx: LayoutContext): LayoutIssue[] {
  const issues: LayoutIssue[] = [];
  const h = ctx.dimensions.heightMm;

  // Handrail height and room on each wall.
  const rh = layout.handrail.heightMm;
  if (layout.handrail.walls.length && (rh < HANDRAIL_MIN_MM || rh > HANDRAIL_MAX_MM)) {
    issues.push({
      level: "warning",
      code: "HANDRAIL_HEIGHT",
      element: "HANDRAIL",
      message: {
        ar: `ارتفاع الدرابزين ${rh} مم — المُوصى به ${HANDRAIL_RECOMMENDED_MM} مم (بين ${HANDRAIL_MIN_MM} و${HANDRAIL_MAX_MM}).`,
        en: `Handrail at ${rh} mm — ${HANDRAIL_RECOMMENDED_MM} mm is recommended (${HANDRAIL_MIN_MM}–${HANDRAIL_MAX_MM}).`,
      },
      fix: { handrail: { ...layout.handrail, heightMm: HANDRAIL_RECOMMENDED_MM } },
    });
  }
  for (const wall of layout.handrail.walls) {
    const runs = freeRuns(wall, [rh - 40, rh + 40], ctx).filter(([a, b]) => b - a >= MIN_RAIL_MM);
    if (!runs.length) {
      issues.push({
        level: "error",
        code: "HANDRAIL_NO_ROOM",
        element: "HANDRAIL",
        message: {
          ar: `مفيش مساحة للدرابزين على الحائط ${W_AR[wall]} (باب أو لوحة تحكم). شيله من الحائط ده.`,
          en: `No room for a handrail on the ${W_EN[wall]} wall (a door or the control panel is in the way). Remove it there.`,
        },
        fix: { handrail: { ...layout.handrail, walls: layout.handrail.walls.filter((w) => w !== wall) } },
      });
    }
  }

  // Mirror: inside the car, clear of doors, the panel and the feature panel.
  const m = layout.mirror;
  if (m && ctx.hasMirror) {
    const band: Span = [m.bottomMm, m.bottomMm + m.heightMm];
    const span: Span = [m.offsetMm, m.offsetMm + m.widthMm];
    const fpAvoid = layout.featurePanel && { wall: layout.featurePanel.wall, span: [layout.featurePanel.offsetMm, layout.featurePanel.offsetMm + layout.featurePanel.widthMm] as Span };
    const clash = (reason: "door" | "cop" | "panel") => {
      const fixed = reseat(m, band, ctx, fpAvoid);
      issues.push({
        level: "error",
        code: reason === "door" ? "MIRROR_OVER_DOOR" : reason === "cop" ? "MIRROR_OVER_COP" : "MIRROR_OVER_PANEL",
        element: "MIRROR",
        message:
          reason === "door"
            ? { ar: "المراية فوق فتحة الباب — لازم تتنقل.", en: "The mirror covers a door opening — it has to move." }
            : reason === "cop"
              ? { ar: "المراية فوق لوحة التحكم — لازم تتنقل.", en: "The mirror covers the control panel — it has to move." }
              : { ar: "المراية فوق البانوه الديكوري.", en: "The mirror overlaps the feature panel." },
        ...(fixed && { fix: { mirror: fixed } }),
      });
    };
    if (doorSpans(m.wall, ctx.doors).some((d) => overlaps(span, d.span, CLEARANCE_MM) && band[0] < d.top)) clash("door");
    else {
      const c = copSpan(m.wall, ctx.cop);
      if (c && overlaps(span, c, CLEARANCE_MM) && overlaps(band, COP_BAND)) clash("cop");
    }
    const fp = layout.featurePanel;
    if (fp && fp.wall === m.wall && overlaps(span, [fp.offsetMm, fp.offsetMm + fp.widthMm])) clash("panel");
    if (m.bottomMm < rh + 60 && layout.handrail.walls.includes(m.wall) && m.bottomMm + m.heightMm > rh) {
      issues.push({
        level: "warning",
        code: "MIRROR_BEHIND_RAIL",
        element: "MIRROR",
        message: {
          ar: "المراية نازلة لورا الدرابزين — يُفضّل تبدأ فوقه.",
          en: "The mirror runs down behind the handrail — it usually starts above it.",
        },
        fix: {
          mirror: {
            ...m,
            bottomMm: Math.min(rh + 60, h - 200),
            heightMm: Math.max(200, Math.min(m.heightMm, h - (rh + 60) - 100)),
          },
        },
      });
    }
  }
  if (m && !ctx.hasMirror) {
    issues.push({
      level: "warning",
      code: "MIRROR_NOT_CHOSEN",
      element: "MIRROR",
      message: { ar: "حددت مكان مراية من غير ما تختار مراية من الإكسسوارات.", en: "A mirror is placed but no mirror is chosen in Accessories." },
      fix: { mirror: null },
    });
  }

  // Feature panel: a full-height accent, so it can never cross a door or the panel.
  const fp = layout.featurePanel;
  if (fp) {
    const span: Span = [fp.offsetMm, fp.offsetMm + fp.widthMm];
    const hitsDoor = doorSpans(fp.wall, ctx.doors).some((d) => overlaps(span, d.span, CLEARANCE_MM));
    const c = copSpan(fp.wall, ctx.cop);
    const hitsCop = !!c && overlaps(span, c, CLEARANCE_MM);
    if (hitsDoor || hitsCop) {
      const mAvoid = layout.mirror && { wall: layout.mirror.wall, span: [layout.mirror.offsetMm, layout.mirror.offsetMm + layout.mirror.widthMm] as Span };
      const fixed = reseat(fp, [0, h], ctx, mAvoid);
      issues.push({
        level: "error",
        code: hitsDoor ? "PANEL_OVER_DOOR" : "PANEL_OVER_COP",
        element: "FEATURE_PANEL",
        message: hitsDoor
          ? { ar: "البانوه الديكوري فوق فتحة الباب.", en: "The feature panel crosses a door opening." }
          : { ar: "البانوه الديكوري فوق لوحة التحكم.", en: "The feature panel covers the control panel." },
        ...(fixed && { fix: { featurePanel: fixed } }),
      });
    }
  }

  if (layout.skirtingMm > 200) {
    issues.push({
      level: "warning",
      code: "SKIRTING_TALL",
      element: "SKIRTING",
      message: { ar: "الوزرة أعلى من 200 مم — المعتاد 100–150 مم.", en: "Skirting above 200 mm — 100–150 mm is usual." },
      fix: { skirtingMm: SKIRTING_DEFAULT_MM },
    });
  }
  return issues;
}

/** Apply every available fix, in order, re-validating after each. */
export function autoFixLayout(layout: CabinLayout, ctx: LayoutContext): CabinLayout {
  let current = layout;
  for (let i = 0; i < 8; i++) {
    const next = validateLayout(current, ctx).find((issue) => issue.fix);
    if (!next) break;
    current = normalizeLayout({ ...current, ...next.fix }, ctx.dimensions);
  }
  return current;
}

/** Handrail pieces on a wall: the free runs at rail height, each at least MIN_RAIL_MM. */
export function handrailRuns(wall: WallId, layout: CabinLayout, ctx: LayoutContext): Span[] {
  const rh = layout.handrail.heightMm;
  return freeRuns(wall, [rh - 40, rh + 40], ctx).filter(([a, b]) => b - a >= MIN_RAIL_MM);
}
