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
import {
  featurePanelPatch,
  featurePanelsOf,
  hasProDesignChoices,
  mirrorPatch,
  mirrorsOf,
  normalizeLedEdges,
  normalizeProDesign,
  normalizeWallPro,
  panelBand,
  reseatAmong,
  validatePro,
  type ProLayoutFields,
  type WallPanels,
  type WallRail,
  type LedEdges,
} from "./layout-pro";
import { PRO_DESIGN_KEYS, PRO_PLACEMENT_KEYS } from "./layout-keys";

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
  /** LED strips along the panel's long edges (with `ledEdges`: any edge lit). */
  led: boolean;
  /** v2: bottom edge from the floor; null/absent = from the skirting. */
  bottomMm?: number | null;
  /** v2: panel height; null/absent = up to the ceiling. */
  heightMm?: number | null;
  /** v2: which edges carry LED; absent = legacy `led` (the long sides). */
  ledEdges?: LedEdges | null;
}

/** A two-tone wall: a lower band in its own finish, the wall's finish above. */
export interface WallSplit {
  /** Top of the lower band from the floor, 300..(cabin height − 300). */
  heightMm: number;
  /** Lower band finish (a wall-finish option); null = the design's main wall finish. */
  lowerOptionId: string | null;
}

/** How one wall is finished. A wall with no entry is the main wall finish, one tone. */
export interface WallTreatment {
  /** This wall's finish (a wall-finish option); null = the design's main wall finish. */
  optionId: string | null;
  split: WallSplit | null;
  /**
   * Panoramic glass. Only on a wall with no door and no control panel; when
   * true, `optionId` and `split` are ignored and a mirror or feature panel on
   * the wall is an error.
   */
  glass: boolean;
  /** v2: vertical panelisation (ignored on a glass wall). */
  panels?: WallPanels | null;
  /** v2: a horizontal mid-rail / bumper. */
  rail?: WallRail | null;
}

export type LightTemperature = "WARM" | "NEUTRAL" | "COOL";
export type CopButtons = "ROUND" | "SQUARE";
export type CopDisplay = "DOT_MATRIX" | "LCD" | "TFT";

/** The lighting mood: rendered in 3D, read by the factory as the LED spec. */
export interface LightingSpec {
  /** 3000 K / 4000 K / 6000 K. */
  temperature: LightTemperature;
  /** 30..100 (%). */
  brightness: number;
  /** A hidden LED strip around the ceiling edge. */
  cove: boolean;
}

/** Control-panel details (its placement stays in the design's copPlacement). */
export interface CopDetails {
  buttons: CopButtons;
  display: CopDisplay;
  braille: boolean;
}

export interface CabinLayout extends ProLayoutFields {
  handrail: { walls: WallId[]; heightMm: number };
  mirror: MirrorPlacement | null;
  featurePanel: FeaturePanelPlacement | null;
  skirtingMm: number;

  /** Per-wall treatment. A missing wall is the main wall finish with no split. */
  walls?: Partial<Record<WallId, WallTreatment>>;
  /** Lighting mood; absent/null = the ceiling's own light. */
  lighting?: LightingSpec | null;
  /** Control-panel details; absent/null = the panel option's own look. */
  cop?: CopDetails | null;
  /** Inside face of the car door(s): a wall-finish option; null = the door option's finish. */
  doorFinishOptionId?: string | null;
  /** Kick plate (skirting) finish: a wall-finish option; null = brushed steel trim. */
  skirtingOptionId?: string | null;
}

/** Walls in reading order for lists (spec sheet, factory view): front, back, left, right. */
export const WALLS_ORDER: WallId[] = ["FRONT", "BACK", "LEFT", "RIGHT"];

/** The design-control fields (everything but the fixtures' placement). */
export const DESIGN_KEYS = ["walls", "lighting", "cop", "doorFinishOptionId", "skirtingOptionId", ...PRO_DESIGN_KEYS] as const;
export type DesignKey = (typeof DESIGN_KEYS)[number];
export type LayoutDesign = Pick<CabinLayout, DesignKey>;
/** The placement fields. */
export const PLACEMENT_KEYS = ["handrail", "mirror", "featurePanel", "skirtingMm", ...PRO_PLACEMENT_KEYS] as const;

/** Only the design-control fields that are set (never the placement). */
export function designFieldsOf(layout: Partial<CabinLayout> | null | undefined): LayoutDesign {
  const out: LayoutDesign = {};
  if (!layout) return out;
  for (const key of DESIGN_KEYS) if (layout[key] !== undefined) (out as Record<string, unknown>)[key] = layout[key];
  return out;
}

/** Whether any design-control field carries a choice (not just null / empty). */
export function hasDesignChoices(layout: Partial<CabinLayout> | null | undefined): boolean {
  if (!layout) return false;
  return (
    (!!layout.walls && Object.keys(layout.walls).length > 0) ||
    !!layout.lighting ||
    !!layout.cop ||
    !!layout.doorFinishOptionId ||
    !!layout.skirtingOptionId ||
    hasProDesignChoices(layout)
  );
}

export const LIGHTING_DEFAULT: LightingSpec = { temperature: "NEUTRAL", brightness: 80, cove: false };
export const LIGHT_TEMPERATURES: LightTemperature[] = ["WARM", "NEUTRAL", "COOL"];
export const LIGHT_KELVIN: Record<LightTemperature, number> = { WARM: 3000, NEUTRAL: 4000, COOL: 6000 };
export const BRIGHTNESS_MIN = 30;
export const BRIGHTNESS_MAX = 100;
export const COP_BUTTONS: CopButtons[] = ["ROUND", "SQUARE"];
export const COP_DISPLAYS: CopDisplay[] = ["DOT_MATRIX", "LCD", "TFT"];
/** A split band keeps this much wall above and below it. */
export const SPLIT_MARGIN_MM = 300;
export const SPLIT_DEFAULT_MM = 1000;

export const NO_TREATMENT: WallTreatment = { optionId: null, split: null, glass: false };

/** The wall's treatment, or the plain one. */
export function wallTreatment(layout: Pick<CabinLayout, "walls"> | null | undefined, wall: WallId): WallTreatment {
  return layout?.walls?.[wall] ?? NO_TREATMENT;
}

/** The walls that are panoramic glass. */
export function glassWalls(layout: Pick<CabinLayout, "walls"> | null | undefined): WallId[] {
  return WALLS.filter((w) => !!layout?.walls?.[w]?.glass);
}

/** Why a wall cannot be glass (a door or the control panel is on it), or null when it can. */
export function glassBlocker(wall: WallId, ctx: Pick<LayoutContext, "doors" | "cop">): "door" | "cop" | null {
  if (ctx.doors.some((d) => d.wall === wall)) return "door";
  if (ctx.cop?.wall === wall) return "cop";
  return null;
}

export type LayoutElement =
  | "HANDRAIL"
  | "MIRROR"
  | "FEATURE_PANEL"
  | "SKIRTING"
  | "WALL"
  | "LIGHTING"
  | "COP"
  | "DOOR"
  | "CEILING"
  | "FLOOR"
  | "LANDING";

export interface LayoutIssue {
  level: "warning" | "error";
  code: string;
  element: LayoutElement;
  message: { ar: string; en: string };
  /** Applying this patch resolves the issue (moves/resizes to a good spot). */
  fix?: Partial<CabinLayout>;
  /** The wall the issue is about (per-wall treatment issues). */
  wall?: WallId;
}

export interface LayoutContext {
  dimensions: Dimensions;
  doors: DoorPlacement[];
  cop: CopPlacement | null;
  /** Whether the design includes a mirror / handrail option at all. */
  hasMirror: boolean;
  hasHandrail: boolean;
  /**
   * Ids of the active wall-finish options. When given, every finish id the
   * layout names must be one of them; omitted = not checked.
   */
  wallOptionIds?: string[];
  /** Ids of the active floor-finish options (the floor border); omitted = not checked. */
  floorOptionIds?: string[];
  /** Walls fixtures must never be recommended onto (the glass walls). */
  avoidWalls?: WallId[];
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
export function doorSpans(wall: WallId, doors: DoorPlacement[]): Array<{ span: Span; top: number }> {
  return doors
    .filter((d) => d.wall === wall)
    .map((d) => ({ span: [d.offsetMm, d.offsetMm + d.widthMm] as Span, top: d.heightMm ?? 2100 }));
}

export function copSpan(wall: WallId, cop: CopPlacement | null): Span | null {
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

/** The walls without a door (and not to be avoided), back first (where fixtures normally go). */
function doorlessWalls(doors: DoorPlacement[], avoid: WallId[] = []): WallId[] {
  const withDoor = new Set(doors.map((d) => d.wall));
  return (["BACK", "LEFT", "RIGHT", "FRONT"] as WallId[]).filter((w) => !withDoor.has(w) && !avoid.includes(w));
}

/** The widest free run on a wall for a band, or null. */
function widestRun(wall: WallId, band: Span, ctx: LayoutContext): Span | null {
  const runs = freeRuns(wall, band, ctx);
  return runs.reduce<Span | null>((best, r) => (!best || r[1] - r[0] > best[1] - best[0] ? r : best), null);
}

/** Where Montra would put each fixture for this car. */
export function recommendedLayout(ctx: LayoutContext): CabinLayout {
  const h = ctx.dimensions.heightMm;
  const free = doorlessWalls(ctx.doors, ctx.avoidWalls);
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
  const fitMirror = (m: MirrorPlacement): MirrorPlacement => {
    const fitted = fit(m);
    const heightMm = Math.round(clamp(fitted.heightMm, 200, dims.heightMm));
    return { ...fitted, heightMm, bottomMm: Math.round(clamp(fitted.bottomMm, 0, dims.heightMm - heightMm)) };
  };
  const mirror = layout.mirror ? fitMirror(layout.mirror) : null;
  const skirtingMm = Math.round(clamp(layout.skirtingMm, 0, SKIRTING_MAX_MM));
  // v2: the feature panels live in an array; a legacy single panel is read into it.
  const panels = featurePanelsOf(layout);
  const writeArray = layout.featurePanels !== undefined || panels.length > 0;
  const fitPanel = (p: FeaturePanelPlacement): FeaturePanelPlacement => {
    const out = fit(p);
    if (p.bottomMm != null) out.bottomMm = Math.round(clamp(p.bottomMm, 0, dims.heightMm - 200));
    else delete out.bottomMm;
    if (p.heightMm != null) out.heightMm = Math.round(clamp(p.heightMm, 200, dims.heightMm - (out.bottomMm ?? skirtingMm)));
    else delete out.heightMm;
    if (p.ledEdges !== undefined) {
      out.ledEdges = normalizeLedEdges(p.ledEdges);
      if (out.ledEdges) out.led = out.ledEdges.top || out.ledEdges.bottom || out.ledEdges.sides;
    }
    return out;
  };
  return {
    handrail: { walls, heightMm: Math.round(clamp(layout.handrail.heightMm, 600, 1300)) },
    mirror,
    featurePanel: null,
    skirtingMm,
    ...(writeArray ? { featurePanels: panels.map(fitPanel) } : {}),
    ...(layout.extraMirrors !== undefined ? { extraMirrors: (layout.extraMirrors ?? []).map(fitMirror) } : {}),
    ...normalizeDesign(layout, dims),
  };
}

const optionIdOr = (v: unknown): string | null => (typeof v === "string" && v.length > 0 ? v : null);
const num = (v: unknown, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? v : fallback);

/**
 * The design-control fields, cleaned: unknown walls dropped, a plain wall
 * (main finish, no split, no glass) left out, the split band kept 300 mm off
 * the floor and the ceiling (dropped when the car is too low for one),
 * brightness 30..100 and every enum one of its values. A field the input does
 * not carry stays absent, so an older layout hashes and saves as before.
 */
export function normalizeDesign(layout: Partial<CabinLayout>, dims: Dimensions): LayoutDesign {
  const out: LayoutDesign = {};
  if (layout.walls !== undefined) {
    const walls: Partial<Record<WallId, WallTreatment>> = {};
    const top = dims.heightMm - SPLIT_MARGIN_MM;
    for (const wall of WALLS) {
      const raw = layout.walls?.[wall] as Partial<WallTreatment> | undefined;
      if (!raw || typeof raw !== "object") continue;
      const split =
        raw.split && typeof raw.split === "object" && top >= SPLIT_MARGIN_MM
          ? {
              heightMm: Math.round(clamp(num(raw.split.heightMm, SPLIT_DEFAULT_MM), SPLIT_MARGIN_MM, top)),
              lowerOptionId: optionIdOr(raw.split.lowerOptionId),
            }
          : null;
      const t: WallTreatment = {
        optionId: optionIdOr(raw.optionId),
        split,
        glass: raw.glass === true,
        ...normalizeWallPro(raw, wallLengthMm(wall, dims), dims.heightMm),
      };
      if (t.optionId || t.split || t.glass || t.panels || t.rail) walls[wall] = t;
    }
    if (Object.keys(walls).length) out.walls = walls;
  }
  if (layout.lighting !== undefined) {
    const l = layout.lighting;
    out.lighting = l
      ? {
          temperature: LIGHT_TEMPERATURES.includes(l.temperature) ? l.temperature : LIGHTING_DEFAULT.temperature,
          brightness: Math.round(clamp(num(l.brightness, LIGHTING_DEFAULT.brightness), BRIGHTNESS_MIN, BRIGHTNESS_MAX)),
          cove: l.cove === true,
        }
      : null;
  }
  if (layout.cop !== undefined) {
    const c = layout.cop;
    out.cop = c
      ? {
          buttons: COP_BUTTONS.includes(c.buttons) ? c.buttons : "ROUND",
          display: COP_DISPLAYS.includes(c.display) ? c.display : "DOT_MATRIX",
          braille: c.braille === true,
        }
      : null;
  }
  if (layout.doorFinishOptionId !== undefined) out.doorFinishOptionId = optionIdOr(layout.doorFinishOptionId);
  if (layout.skirtingOptionId !== undefined) out.skirtingOptionId = optionIdOr(layout.skirtingOptionId);
  Object.assign(out, normalizeProDesign(layout, dims));
  return out;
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
export function reseat<T extends { wall: WallId; offsetMm: number; widthMm: number }>(
  p: T,
  band: Span,
  ctx: LayoutContext,
  avoid?: { wall: WallId; span: Span } | null,
): T | null {
  const avoidWalls = ctx.avoidWalls ?? [];
  const walls = [p.wall, ...doorlessWalls(ctx.doors, avoidWalls).filter((w) => w !== p.wall)].filter((w) => !avoidWalls.includes(w));
  for (const wall of walls) {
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
          ar: `لا توجد مساحة للدرابزين على الجدار ${W_AR[wall]} (باب أو لوحة تحكم). أزِله من هذا الجدار.`,
          en: `No room for a handrail on the ${W_EN[wall]} wall (a door or the control panel is in the way). Remove it there.`,
        },
        fix: { handrail: { ...layout.handrail, walls: layout.handrail.walls.filter((w) => w !== wall) } },
      });
    }
  }

  // Mirrors: inside the car, clear of doors, the panel and the feature panels (every mirror).
  const panels = featurePanelsOf(layout);
  const mirrors = mirrorsOf(layout);
  if (ctx.hasMirror)
    mirrors.forEach((m, mi) => {
      const band: Span = [m.bottomMm, m.bottomMm + m.heightMm];
      const span: Span = [m.offsetMm, m.offsetMm + m.widthMm];
      const panelOnWall = panels.find((p) => p.wall === m.wall && overlaps(span, [p.offsetMm, p.offsetMm + p.widthMm]) && overlaps(band, panelBand(p, layout, h)));
      const clash = (reason: "door" | "cop" | "panel") => {
        const fixed = reseatAmong(m, band, ctx, layout, { mirror: mi });
        issues.push({
          level: "error",
          code: reason === "door" ? "MIRROR_OVER_DOOR" : reason === "cop" ? "MIRROR_OVER_COP" : "MIRROR_OVER_PANEL",
          element: "MIRROR",
          message:
            reason === "door"
              ? { ar: "المرآة فوق فتحة الباب — يجب نقلها.", en: "The mirror covers a door opening — it has to move." }
              : reason === "cop"
                ? { ar: "المرآة فوق لوحة التحكم — يجب نقلها.", en: "The mirror covers the control panel — it has to move." }
                : { ar: "المرآة فوق لوحة الديكور.", en: "The mirror overlaps the feature panel." },
          ...(fixed && { fix: mirrorPatch(layout, mi, fixed) }),
        });
      };
      if (doorSpans(m.wall, ctx.doors).some((d) => overlaps(span, d.span, CLEARANCE_MM) && band[0] < d.top)) clash("door");
      else {
        const c = copSpan(m.wall, ctx.cop);
        if (c && overlaps(span, c, CLEARANCE_MM) && overlaps(band, COP_BAND)) clash("cop");
      }
      if (panelOnWall) clash("panel");
      if (m.bottomMm < rh + 60 && layout.handrail.walls.includes(m.wall) && m.bottomMm + m.heightMm > rh && layout.mirrorStyle?.shape !== "FULL_HEIGHT") {
        issues.push({
          level: "warning",
          code: "MIRROR_BEHIND_RAIL",
          element: "MIRROR",
          message: {
            ar: "المرآة تنزل خلف الدرابزين — يُفضّل أن تبدأ فوقه.",
            en: "The mirror runs down behind the handrail — it usually starts above it.",
          },
          fix: mirrorPatch(layout, mi, {
            ...m,
            bottomMm: Math.min(rh + 60, h - 200),
            heightMm: Math.max(200, Math.min(m.heightMm, h - (rh + 60) - 100)),
          }),
        });
      }
    });
  if (mirrors.length && !ctx.hasMirror) {
    issues.push({
      level: "warning",
      code: "MIRROR_NOT_CHOSEN",
      element: "MIRROR",
      message: { ar: "حددتَ مكان مرآة دون أن تختار مرآة من الإكسسوارات.", en: "A mirror is placed but no mirror is chosen in Accessories." },
      fix: { mirror: null, ...(layout.extraMirrors?.length ? { extraMirrors: [] } : {}) },
    });
  }

  // Feature panels: clear of every door and the control panel where their band meets them.
  panels.forEach((fp, pi) => {
    const span: Span = [fp.offsetMm, fp.offsetMm + fp.widthMm];
    const band = panelBand(fp, layout, h);
    const hitsDoor = doorSpans(fp.wall, ctx.doors).some((d) => overlaps(span, d.span, CLEARANCE_MM) && band[0] < d.top);
    const c = copSpan(fp.wall, ctx.cop);
    const hitsCop = !!c && overlaps(span, c, CLEARANCE_MM) && overlaps(band, COP_BAND);
    if (hitsDoor || hitsCop) {
      const fixed = reseatAmong(fp, band, ctx, layout, { panel: pi });
      issues.push({
        level: "error",
        code: hitsDoor ? "PANEL_OVER_DOOR" : "PANEL_OVER_COP",
        element: "FEATURE_PANEL",
        message: hitsDoor
          ? { ar: "لوحة الديكور فوق فتحة الباب.", en: "The feature panel crosses a door opening." }
          : { ar: "لوحة الديكور فوق لوحة التحكم.", en: "The feature panel covers the control panel." },
        ...(fixed && { fix: featurePanelPatch(layout, pi, fixed) }),
      });
    }
  });

  issues.push(...validateDesign(layout, ctx));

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


/** The per-wall, lighting, control-panel and finish rules (design control v1). */
function validateDesign(layout: CabinLayout, ctx: LayoutContext): LayoutIssue[] {
  const issues: LayoutIssue[] = [];
  const h = ctx.dimensions.heightMm;
  const known = ctx.wallOptionIds ? new Set(ctx.wallOptionIds) : null;
  const unknown = (id: string | null | undefined) => !!id && !!known && !known.has(id);
  const glass = glassWalls(layout);
  const away: LayoutContext = { ...ctx, avoidWalls: [...new Set([...(ctx.avoidWalls ?? []), ...glass])] };

  for (const wall of WALLS) {
    const tr = layout.walls?.[wall];
    if (!tr) continue;
    const wallAr = W_AR[wall];
    const wallEn = W_EN[wall];
    const patchWall = (next: WallTreatment): Partial<CabinLayout> => ({ walls: { ...layout.walls, [wall]: next } });

    if (unknown(tr.optionId)) {
      issues.push({
        level: "error",
        code: "WALL_FINISH_UNKNOWN",
        element: "WALL",
        wall,
        message: {
          ar: `تشطيب الجدار ${wallAr} غير متاح حاليًا — سيعود إلى التشطيب الأساسي.`,
          en: `The ${wallEn} wall's finish is no longer offered — it goes back to the main finish.`,
        },
        fix: patchWall({ ...tr, optionId: null }),
      });
    }
    if (tr.split && unknown(tr.split.lowerOptionId)) {
      issues.push({
        level: "error",
        code: "WALL_SPLIT_FINISH_UNKNOWN",
        element: "WALL",
        wall,
        message: {
          ar: `تشطيب الجزء السفلي للجدار ${wallAr} غير متاح حاليًا.`,
          en: `The lower band finish on the ${wallEn} wall is no longer offered.`,
        },
        fix: patchWall({ ...tr, split: { ...tr.split, lowerOptionId: null } }),
      });
    }
    if (tr.split && (tr.split.heightMm < SPLIT_MARGIN_MM || tr.split.heightMm > h - SPLIT_MARGIN_MM)) {
      const ok = h - SPLIT_MARGIN_MM >= SPLIT_MARGIN_MM;
      issues.push({
        level: "error",
        code: "WALL_SPLIT_HEIGHT",
        element: "WALL",
        wall,
        message: {
          ar: `خط التقسيم على الجدار ${wallAr} يجب أن يكون بين ${SPLIT_MARGIN_MM} و${h - SPLIT_MARGIN_MM} مم من الأرض.`,
          en: `The two-tone line on the ${wallEn} wall must sit ${SPLIT_MARGIN_MM}–${h - SPLIT_MARGIN_MM} mm from the floor.`,
        },
        fix: patchWall({
          ...tr,
          split: ok ? { ...tr.split, heightMm: Math.round(clamp(tr.split.heightMm, SPLIT_MARGIN_MM, h - SPLIT_MARGIN_MM)) } : null,
        }),
      });
    }

    if (!tr.glass) continue;
    const blocker = glassBlocker(wall, ctx);
    if (blocker) {
      issues.push({
        level: "error",
        code: blocker === "door" ? "GLASS_WALL_DOOR" : "GLASS_WALL_COP",
        element: "WALL",
        wall,
        message:
          blocker === "door"
            ? {
                ar: `الجدار ${wallAr} فيه باب — لا يمكن أن يكون زجاجًا بانوراميًا.`,
                en: `The ${wallEn} wall has a door — it can't be panoramic glass.`,
              }
            : {
                ar: `لوحة التحكم على الجدار ${wallAr} — لا يمكن أن يكون زجاجًا بانوراميًا.`,
                en: `The control panel is on the ${wallEn} wall — it can't be panoramic glass.`,
              },
        fix: patchWall({ ...tr, glass: false }),
      });
    }
    mirrorsOf(layout).forEach((m, mi) => {
      if (m.wall !== wall) return;
      const band: Span = [m.bottomMm, m.bottomMm + m.heightMm];
      const moved = reseatAmong(m, band, away, layout, { mirror: mi });
      issues.push({
        level: "error",
        code: "GLASS_WALL_MIRROR",
        element: "MIRROR",
        wall,
        message: {
          ar: `المرآة على الجدار ${wallAr} وهو زجاجي — انقلها إلى جدار آخر.`,
          en: `The mirror is on the glass ${wallEn} wall — move it to another wall.`,
        },
        fix: moved ? mirrorPatch(layout, mi, moved) : mi === 0 ? patchWall({ ...tr, glass: false }) : mirrorPatch(layout, mi, null),
      });
    });
    featurePanelsOf(layout).forEach((fp, pi) => {
      if (fp.wall !== wall) return;
      const moved = reseatAmong(fp, panelBand(fp, layout, h), away, layout, { panel: pi });
      issues.push({
        level: "error",
        code: "GLASS_WALL_PANEL",
        element: "FEATURE_PANEL",
        wall,
        message: {
          ar: `لوحة الديكور على الجدار ${wallAr} وهو زجاجي — انقلها إلى جدار آخر.`,
          en: `The feature panel is on the glass ${wallEn} wall — move it to another wall.`,
        },
        fix: featurePanelPatch(layout, pi, moved),
      });
    });
    if (layout.handrail.walls.includes(wall)) {
      issues.push({
        level: "warning",
        code: "GLASS_WALL_HANDRAIL",
        element: "HANDRAIL",
        wall,
        message: {
          ar: `سيُركَّب الدرابزين على الجدار ${wallAr} على إطار الزجاج.`,
          en: `The handrail on the glass ${wallEn} wall is mounted on the glass frame.`,
        },
      });
    }
  }

  const l = layout.lighting;
  if (l) {
    const badTemp = !LIGHT_TEMPERATURES.includes(l.temperature);
    const badBrightness = !(l.brightness >= BRIGHTNESS_MIN && l.brightness <= BRIGHTNESS_MAX);
    if (badTemp || badBrightness) {
      issues.push({
        level: "error",
        code: "LIGHTING_INVALID",
        element: "LIGHTING",
        message: {
          ar: `يجب أن تكون الإضاءة دافئة أو محايدة أو باردة، وشدتها بين ${BRIGHTNESS_MIN} و${BRIGHTNESS_MAX}%.`,
          en: `Lighting must be warm, neutral or cool, at ${BRIGHTNESS_MIN}–${BRIGHTNESS_MAX}% brightness.`,
        },
        fix: {
          lighting: {
            temperature: badTemp ? LIGHTING_DEFAULT.temperature : l.temperature,
            brightness: badBrightness ? Math.round(clamp(Number.isFinite(l.brightness) ? l.brightness : LIGHTING_DEFAULT.brightness, BRIGHTNESS_MIN, BRIGHTNESS_MAX)) : l.brightness,
            cove: !!l.cove,
          },
        },
      });
    }
  }
  const c = layout.cop;
  if (c && (!COP_BUTTONS.includes(c.buttons) || !COP_DISPLAYS.includes(c.display))) {
    issues.push({
      level: "error",
      code: "COP_DETAILS_INVALID",
      element: "COP",
      message: { ar: "تفاصيل لوحة التحكم غير صالحة — ستعود إلى الافتراضي.", en: "The control panel details aren't valid — they go back to the default." },
      fix: {
        cop: {
          buttons: COP_BUTTONS.includes(c.buttons) ? c.buttons : "ROUND",
          display: COP_DISPLAYS.includes(c.display) ? c.display : "DOT_MATRIX",
          braille: !!c.braille,
        },
      },
    });
  }
  if (unknown(layout.doorFinishOptionId)) {
    issues.push({
      level: "error",
      code: "DOOR_FINISH_UNKNOWN",
      element: "DOOR",
      message: { ar: "تشطيب الباب من الداخل غير متاح حاليًا.", en: "The door's inside finish is no longer offered." },
      fix: { doorFinishOptionId: null },
    });
  }
  if (unknown(layout.skirtingOptionId)) {
    issues.push({
      level: "error",
      code: "SKIRTING_FINISH_UNKNOWN",
      element: "SKIRTING",
      message: { ar: "تشطيب الوزرة غير متاح حاليًا.", en: "The skirting finish is no longer offered." },
      fix: { skirtingOptionId: null },
    });
  }
  issues.push(...validatePro(layout, ctx));
  return issues;
}

/** Apply every available fix, in order, re-validating after each. */
export function autoFixLayout(layout: CabinLayout, ctx: LayoutContext): CabinLayout {
  let current = layout;
  for (let i = 0; i < 16; i++) {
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
