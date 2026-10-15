/**
 * What the Export menu hands the printable spec sheet (`/studio/print`), and
 * the rows the sheet shows. Pure: no React, no store, no DOM beyond the
 * `Storage` passed in — so it is unit-tested and the print page renders only
 * from the payload.
 *
 * Why a payload rather than the store: during a shared preview the store's
 * persistence is frozen on the visitor's OWN design, so a new tab reading the
 * persisted store would print the wrong cabin. The menu therefore writes
 * everything the sheet needs to sessionStorage (copied into a tab opened with
 * `window.open`) before opening the page.
 *
 * Customers never see manufacturers: the payload carries the quote's total and
 * currency only — never its lines — and no price at all for a shared preview.
 */
import { LIGHT_KELVIN, WALLS_ORDER, wallTreatment, type CabinLayout } from "../layout";
import { groupForSlot } from "../slots";
import { evaluateDesign, type CheckLevel, type EngineeringSummary } from "../engineering";
import { finishGroupName } from "../finish-labels";
import { COP_WIDTH_MM, type CopPlacement, type DoorOpening, type WallId } from "../geometry";
import { doorOpeningLabel, type StudioKey } from "../studio-i18n";
import type { CabinCatalog, CabinQuote, ElevatorType, ElevatorTypeProfile } from "../types";
import type { DrawingInput } from "../drawings";
import { proDesignRows, proOptionIds } from "./pro-rows";

export const PRINT_STORAGE_KEY = "montra-studio-print";

export type Locale = "ar" | "en";

export interface PrintDoor {
  wall: WallId;
  offsetMm: number;
  widthMm: number;
  heightMm: number;
  opening: DoorOpening;
}

export interface PrintOption {
  /** Group name in the export locale. */
  group: string;
  /** Selected option name in the export locale. */
  option: string;
  /** The group renders the car operating panel (its type goes on the COP row). */
  isCop: boolean;
}

export interface PrintPayload {
  v: 1;
  locale: Locale;
  /** ISO timestamp of the export. */
  createdAt: string;
  /** Exported from a shared (read-only) link: never carries a price. */
  shared: boolean;
  name: string;
  elevatorType: ElevatorType;
  /** Type name in the export locale ("Passenger lift" / "مصعد ركاب"). */
  typeName: string;
  /** English type name: the DXF title block is ASCII-only. */
  typeNameEn: string;
  /** The customer's chosen load; null = the recommended load for the area applies. */
  ratedLoadKg: number | null;
  dimensions: { widthMm: number; depthMm: number; heightMm: number };
  doors: PrintDoor[];
  cop: CopPlacement | null;
  optionIds: string[];
  options: PrintOption[];
  engineering: EngineeringSummary;
  quote: { total: number; currency: string } | null;
  /** Opaque PNG data URL of the 3D view; null when there is none (or it didn't fit in storage). */
  snapshot: string | null;
  /** PNG of the cabin from the passenger's eye; absent on older payloads, null when there is none. */
  interior?: string | null;
  /** Fixtures as drawn (handrails, mirror, feature panel, skirting); absent on older payloads. */
  layout?: CabinLayout | null;
  /**
   * Names (export locale) of the wall-finish options the layout refers to —
   * per-wall, lower band, door and skirting finishes — plus the main wall
   * finish under `main`. Absent on older payloads.
   */
  finishNames?: Record<string, string>;
}

/** What `buildPrintPayload` reads — the studio store's relevant slice. */
export interface PrintSource {
  designName: string;
  elevatorType: ElevatorType;
  ratedLoadKg: number | null;
  dimensions: { widthMm: number; depthMm: number; heightMm: number };
  doors: Array<{ wall: WallId; offsetMm: number; widthMm: number; heightMm?: number; opening?: DoorOpening }>;
  cop: CopPlacement | null;
  selections: Record<string, string[]>;
  catalog: CabinCatalog | null;
  profile: ElevatorTypeProfile;
  quote: CabinQuote | null;
  /** The quote is for an older design (in flight or failed): leave it off. */
  quoteStale: boolean;
  sharedPreview: boolean;
  layout?: CabinLayout | null;
}

const pick = (locale: Locale, en: string, ar?: string | null) => (locale === "ar" && ar ? ar : en);

export function buildPrintPayload(
  src: PrintSource,
  opts: { locale: Locale; snapshot: string | null; interior?: string | null; now?: Date },
): PrintPayload {
  const { locale } = opts;
  const doors: PrintDoor[] = src.doors.map((d) => ({
    wall: d.wall,
    offsetMm: d.offsetMm,
    widthMm: d.widthMm,
    heightMm: d.heightMm ?? src.profile.defaults.doorHeightMm,
    opening: d.opening ?? src.profile.defaults.opening,
  }));

  const optionIds: string[] = [];
  const options: PrintOption[] = [];
  const groups = [...(src.catalog?.groups ?? [])].sort((a, b) => a.sortOrder - b.sortOrder);
  for (const group of groups) {
    for (const id of src.selections[group.id] ?? []) {
      const option = group.options.find((o) => o.id === id);
      if (!option) continue;
      optionIds.push(id);
      options.push({
        group: finishGroupName(src.elevatorType, group, locale),
        option: pick(locale, option.name, option.nameAr),
        isCop: group.renderSlot === "COP" || (!group.renderSlot && group.code === "CONTROL_PANEL"),
      });
    }
  }

  const engineering = evaluateDesign({
    elevatorType: src.elevatorType,
    widthMm: src.dimensions.widthMm,
    depthMm: src.dimensions.depthMm,
    heightMm: src.dimensions.heightMm,
    ratedLoadKg: src.ratedLoadKg,
    doors,
    profile: src.profile,
  });

  const showPrice = !src.sharedPreview && !src.quoteStale && !!src.quote;

  // The layout names wall-finish options by id: carry their names for the sheet.
  const finishNames: Record<string, string> = {};
  const wallGroup = groupForSlot(src.catalog, "WALL");
  const nameOf = (id: string | null | undefined) => {
    const o = id ? wallGroup?.options.find((x) => x.id === id) : undefined;
    if (o) finishNames[o.id] = pick(locale, o.name, o.nameAr);
  };
  const l = src.layout;
  if (l) {
    for (const w of WALLS_ORDER) {
      const tr = l.walls?.[w];
      nameOf(tr?.optionId);
      nameOf(tr?.split?.lowerOptionId);
    }
    nameOf(l.doorFinishOptionId);
    nameOf(l.skirtingOptionId);
    // v2: finishes from any group (the floor border is a floor finish).
    const all = (src.catalog?.groups ?? []).flatMap((g) => g.options);
    for (const id of proOptionIds(l)) {
      const o = all.find((x) => x.id === id);
      if (o) finishNames[o.id] = pick(locale, o.name, o.nameAr);
    }
  }
  const mainId = wallGroup && src.selections[wallGroup.id]?.[0];
  const main = mainId ? wallGroup?.options.find((o) => o.id === mainId) : undefined;
  if (main) finishNames.main = pick(locale, main.name, main.nameAr);

  return {
    v: 1,
    locale,
    createdAt: (opts.now ?? new Date()).toISOString(),
    shared: src.sharedPreview,
    name: src.designName.trim(),
    elevatorType: src.elevatorType,
    typeName: pick(locale, src.profile.name, src.profile.nameAr),
    typeNameEn: src.profile.name,
    ratedLoadKg: src.ratedLoadKg,
    dimensions: { ...src.dimensions },
    doors,
    cop: src.cop ? { ...src.cop } : null,
    optionIds,
    options,
    engineering,
    quote: showPrice ? { total: src.quote!.total, currency: src.quote!.currency } : null,
    snapshot: opts.snapshot,
    interior: opts.interior ?? null,
    layout: src.layout ?? null,
    finishNames,
  };
}

/** The drawings' input, rebuilt from a payload. */
export function drawingInputOf(p: PrintPayload): DrawingInput {
  return {
    elevatorType: p.elevatorType,
    dimensions: p.dimensions,
    doors: p.doors.map((d, i) => ({ id: `d${i}`, ...d })),
    cop: p.cop,
    copWidthMm: COP_WIDTH_MM,
    layout: p.layout ?? null,
  };
}

/** Local `yyyy-mm-dd` of the export — the drawings' title block and the sheet header. */
export function isoDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

/** The print page's URL for one export: `e` ties the tab to that export's payload. */
export function printHref(createdAt: string): string {
  return `/studio/print?e=${encodeURIComponent(createdAt)}`;
}

/**
 * Writes the payload (after removing any earlier one); if it does not fit (a large 3D image), writes it again
 * without the image. Returns what was stored, or null when storage is
 * unavailable altogether.
 */
export function storePrintPayload(
  storage: Pick<Storage, "setItem" | "removeItem">,
  payload: PrintPayload,
): PrintPayload | null {
  try {
    // A stale payload must never survive a failed write.
    storage.removeItem(PRINT_STORAGE_KEY);
  } catch {}
  // Too big for storage: drop the inside view first, then the outside one too.
  const attempts: PrintPayload[] = [payload];
  if (payload.interior) attempts.push({ ...payload, interior: null });
  if (payload.snapshot) attempts.push({ ...payload, interior: null, snapshot: null });
  for (const attempt of attempts) {
    try {
      storage.setItem(PRINT_STORAGE_KEY, JSON.stringify(attempt));
      return attempt;
    } catch {}
  }
  return null;
}

/**
 * Reads a payload back; anything missing, malformed or from another version is
 * null — and so is one from another export when `expectCreatedAt` is given.
 */
export function readPrintPayload(
  storage: Pick<Storage, "getItem"> | null | undefined,
  expectCreatedAt?: string | null,
): PrintPayload | null {
  try {
    const raw = storage?.getItem(PRINT_STORAGE_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<PrintPayload> | null;
    if (!p || p.v !== 1 || !p.dimensions || !Array.isArray(p.doors) || !Array.isArray(p.options) || !p.engineering)
      return null;
    if (p.locale !== "ar" && p.locale !== "en") return null;
    if (expectCreatedAt && p.createdAt !== expectCreatedAt) return null;
    return p as PrintPayload;
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ rows */

/** A run of text; `n` runs are numbers and render `dir="ltr"`. */
export type Seg = string | { n: string };

export interface SpecRow {
  label: string;
  value: Seg[];
}

type T = (key: StudioKey) => string;

const mm = (v: number) => String(Math.round(v));

/** The sheet's main specification table. */
export function specRows(p: PrintPayload, t: T): SpecRow[] {
  const { widthMm, depthMm, heightMm } = p.dimensions;
  const e = p.engineering;
  const load = p.ratedLoadKg ?? e.recommendedLoadKg;
  const rows: SpecRow[] = [
    { label: t("sheet.type"), value: [p.typeName] },
    {
      label: t("sheet.size"),
      value: [{ n: `${mm(widthMm)} × ${mm(depthMm)} × ${mm(heightMm)}` }, ` ${t("unit.mm")}`],
    },
    { label: t("sheet.area"), value: [{ n: e.areaM2.toFixed(2) }, ` ${t("unit.m2")}`] },
    {
      label: t("sheet.load"),
      value: [{ n: String(load) }, ` ${t("unit.kg")}`, ...(p.ratedLoadKg === null ? [` (${t("sheet.loadRecommended")})`] : [])],
    },
    { label: t("sheet.persons"), value: [{ n: String(e.persons) }] },
  ];
  p.doors.forEach((d, i) => {
    rows.push({
      label: t("sheet.door").replace("{n}", String(i + 1)),
      value: [
        `${t("sheet.doorWall").replace("{wall}", t(`wall.${d.wall}` as StudioKey))} · ${doorOpeningLabel(t, p.elevatorType, d.opening)} · `,
        { n: `${mm(d.widthMm)} × ${mm(d.heightMm)}` },
        ` ${t("unit.mm")} · ${t("sheet.offset")} `,
        { n: mm(d.offsetMm) },
        ` ${t("unit.mm")}`,
      ],
    });
  });
  const copType = p.options.find((o) => o.isCop)?.option;
  rows.push({
    label: t("sheet.cop"),
    value: p.cop
      ? [
          `${t("sheet.doorWall").replace("{wall}", t(`wall.${p.cop.wall}` as StudioKey))} · ${t("sheet.offset")} `,
          { n: mm(p.cop.offsetMm) },
          ` ${t("unit.mm")}`,
          ...(copType ? [` · ${copType}`] : []),
        ]
      : [t("sheet.copNone"), ...(copType ? [` · ${copType}`] : [])],
  });
  return rows;
}

/** Selected finishes and options, one row per selection (group → option). */
export function optionRows(p: PrintPayload): Array<{ group: string; option: string }> {
  return p.options.map(({ group, option }) => ({ group, option }));
}

/** Engineering checks in the sheet's language. */
export function checkRows(p: PrintPayload): Array<{ level: CheckLevel; text: string }> {
  return p.engineering.checks.map((c) => ({ level: c.level, text: c.message[p.locale] }));
}

/**
 * The design-control rows (design control v1): each wall's finish (two-tone
 * bands, or glass) when any wall has its own treatment, the lighting mood,
 * the control panel's details and the door and skirting finishes. Empty for a
 * layout that sets none of them.
 */
export function designRows(p: PrintPayload, t: T): SpecRow[] {
  const l = p.layout;
  if (!l) return [];
  const names = p.finishNames ?? {};
  const main = names.main ?? t("sheet.mainFinish");
  const nameOf = (id: string | null | undefined) => (id ? (names[id] ?? id) : main);
  const rows: SpecRow[] = [];

  if (l.walls && Object.keys(l.walls).length) {
    for (const w of WALLS_ORDER) {
      const tr = wallTreatment(l, w);
      const label = t(`walls.name.${w}` as StudioKey);
      if (tr.glass) rows.push({ label, value: [t("sheet.glass")] });
      else if (tr.split)
        rows.push({
          label,
          value: [
            `${t("sheet.lower")}: ${nameOf(tr.split.lowerOptionId)} ${t("sheet.upTo")} `,
            { n: mm(tr.split.heightMm) },
            ` ${t("unit.mm")} · ${t("sheet.upper")}: ${nameOf(tr.optionId)}`,
          ],
        });
      else rows.push({ label, value: [nameOf(tr.optionId)] });
    }
  }
  if (l.lighting) {
    rows.push({
      label: t("sheet.lighting"),
      value: [
        `${t(`light.${l.lighting.temperature}` as StudioKey)} (`,
        { n: `${LIGHT_KELVIN[l.lighting.temperature]} K` },
        ") · ",
        { n: `${l.lighting.brightness}%` },
        ...(l.lighting.cove ? [` · ${t("sheet.cove")}`] : []),
      ],
    });
  }
  if (l.cop) {
    rows.push({
      label: t("sheet.copDetails"),
      value: [
        `${t("copd.buttons")}: ${t(`copd.${l.cop.buttons}` as StudioKey)} · ${t("copd.display")}: ${t(`copd.${l.cop.display}` as StudioKey)}${l.cop.braille ? ` · ${t("sheet.braille")}` : ""}`,
      ],
    });
  }
  if (l.doorFinishOptionId) rows.push({ label: t("sheet.doorFinish"), value: [nameOf(l.doorFinishOptionId)] });
  if (l.skirtingOptionId)
    rows.push({
      label: t("sheet.skirtingFinish"),
      value: [`${nameOf(l.skirtingOptionId)} · `, { n: mm(l.skirtingMm) }, ` ${t("unit.mm")}`],
    });
  rows.push(...proDesignRows(l, p.dimensions, names, t));
  return rows;
}
