/**
 * The spec sheet's design-control v2 rows (Pro depth): wall panelisation and
 * mid-rails, corner trims, every feature panel and mirror with the mirrors'
 * style, the handrail's style, the ceiling's light layout / frame / drop, the
 * floor's border / pattern / sill, the car door's details and the landing.
 * Pure: the payload in, rows out. Rows only for what the design sets.
 */
import { WALLS_ORDER, wallTreatment, type CabinLayout } from "../layout";
import {
  featurePanelsOf,
  ledEdgesOf,
  mirrorsOf,
  panelCount,
  type LedEdges,
} from "../layout-pro";
import { wallLengthMm } from "../geometry";
import type { StudioKey } from "../studio-i18n";

type T = (key: StudioKey) => string;
type Seg = string | { n: string };
export interface ProRow {
  label: string;
  value: Seg[];
}

const mm = (v: number) => String(Math.round(v));

/** Every option id the v2 fields name (wall and floor finishes), for the sheet's name lookup. */
export function proOptionIds(layout: CabinLayout | null | undefined): string[] {
  if (!layout) return [];
  const ids: Array<string | null | undefined> = [];
  for (const w of WALLS_ORDER) {
    const tr = layout.walls?.[w];
    ids.push(tr?.panels?.jointOptionId, tr?.rail?.optionId);
  }
  for (const p of featurePanelsOf(layout)) ids.push(p.optionId);
  ids.push(
    layout.handrailStyle?.optionId,
    layout.ceiling?.frameOptionId,
    layout.floor?.borderOptionId,
    layout.floor?.sillOptionId,
    layout.carDoor?.frameOptionId,
    layout.corners?.optionId,
    layout.landing?.frameOptionId,
    layout.landing?.wallOptionId,
  );
  return [...new Set(ids.filter((id): id is string => !!id))];
}

/** "sides, top" — the lit edges of a feature panel. */
function edgesText(edges: LedEdges, t: T): string {
  return (["sides", "top", "bottom"] as const)
    .filter((e) => edges[e])
    .map((e) => t(`pro.edge.${e}` as StudioKey))
    .join(", ");
}

export function proDesignRows(
  l: CabinLayout,
  dims: { widthMm: number; depthMm: number; heightMm: number },
  names: Record<string, string>,
  t: T,
): ProRow[] {
  const rows: ProRow[] = [];
  const nameOr = (id: string | null | undefined, fallback: string) => (id ? (names[id] ?? id) : fallback);
  const steel = t("pro.steel");
  const wallName = (w: string) => t(`wall.${w}` as StudioKey);

  for (const w of WALLS_ORDER) {
    const tr = wallTreatment(l, w);
    const label = t(`walls.name.${w}` as StudioKey);
    if (tr.panels && !tr.glass) {
      const n = panelCount(tr.panels, wallLengthMm(w, dims));
      rows.push({
        label: `${label} · ${t("pro.panels.title")}`,
        value: [
          `${t("pro.sheet.panels").replace("{n}", String(n))} (`,
          { n: mm(wallLengthMm(w, dims) / n) },
          ` ${t("unit.mm")}) · ${t(`pro.joint.${tr.panels.joint}` as StudioKey)}${tr.panels.joint === "STEEL_STRIP" ? ` · ${nameOr(tr.panels.jointOptionId, steel)}` : ""}`,
        ],
      });
    }
    if (tr.rail) {
      rows.push({
        label: `${label} · ${t("pro.rail.title")}`,
        value: [`${t("pro.sheet.centre")} `, { n: mm(tr.rail.heightMm) }, ` ${t("unit.mm")} · `, { n: mm(tr.rail.sizeMm) }, ` ${t("unit.mm")} · ${nameOr(tr.rail.optionId, steel)}`],
      });
    }
  }
  if (l.corners && l.corners.profile !== "SQUARE")
    rows.push({ label: t("pro.corners.title"), value: [`${t(`pro.corner.${l.corners.profile}` as StudioKey)} · ${nameOr(l.corners.optionId, steel)}`] });

  featurePanelsOf(l).forEach((p, i) => {
    const edges = edgesText(ledEdgesOf(p), t);
    rows.push({
      label: t("pro.panel.n").replace("{n}", String(i + 1)),
      value: [
        `${wallName(p.wall)} · ${t("sheet.offset")} `,
        { n: mm(p.offsetMm) },
        ` · `,
        { n: mm(p.widthMm) },
        p.heightMm != null ? " × " : "",
        ...(p.heightMm != null ? [{ n: mm(p.heightMm) }] : []),
        ` ${t("unit.mm")}`,
        p.heightMm != null ? ` · ${t("layout.fromFloor")} ` : ` · ${t("pro.panel.full")}`,
        ...(p.heightMm != null ? [{ n: mm(p.bottomMm ?? l.skirtingMm) }] : []),
        ` · ${nameOr(p.optionId, t("layout.contrast"))}${edges ? ` · LED: ${edges}` : ""}`,
      ],
    });
  });

  const mirrors = mirrorsOf(l);
  if (mirrors.length > 1)
    mirrors.forEach((m, i) =>
      rows.push({
        label: t("pro.sheet.mirror").replace("{n}", String(i + 1)),
        value: [`${wallName(m.wall)} · `, { n: `${mm(m.widthMm)} × ${mm(m.heightMm)}` }, ` ${t("unit.mm")} · ${t("layout.fromFloor")} `, { n: mm(m.bottomMm) }],
      }),
    );
  if (l.mirrorStyle) {
    const s = l.mirrorStyle;
    rows.push({
      label: t("pro.mirror.style"),
      value: [
        t(`pro.shape.${s.shape}` as StudioKey),
        ...(s.shape === "ROUNDED" ? [" · R ", { n: mm(s.radiusMm) }, ` ${t("unit.mm")}`] : []),
        ` · ${t(`pro.mirrorFrame.${s.frame}` as StudioKey)} · ${t(`pro.tint.${s.tint}` as StudioKey)}`,
      ],
    });
  }
  if (l.handrailStyle) {
    const h = l.handrailStyle;
    rows.push({
      label: t("pro.handrail.title"),
      value: [
        `${t(`pro.profile.${h.profile}` as StudioKey)} · Ø `,
        { n: mm(h.diameterMm) },
        ` ${t("unit.mm")} · ${t(`pro.ends.${h.ends}` as StudioKey)}${h.wrapCorners ? ` · ${t("pro.handrail.wrap")}` : ""} · ${nameOr(h.optionId, t("pro.handrail.asOption"))}`,
      ],
    });
  }
  const c = l.ceiling;
  if (c) {
    const li = c.lights;
    if (li)
      rows.push({
        label: t("pro.lights.title"),
        value:
          li.layout === "SPOTS"
            ? [`${t("pro.lights.SPOTS")} `, { n: `${li.rows} × ${li.cols}` }, ` · Ø `, { n: mm(li.spotDiameterMm) }, ` ${t("unit.mm")}`]
            : li.layout === "LINEAR"
              ? [`${t("pro.lights.LINEAR")} × `, { n: String(li.count) }, ` · ${t(`pro.lights.${li.direction}` as StudioKey)}`]
              : [t(`pro.lights.${li.layout}` as StudioKey)],
      });
    if (c.frameOptionId) rows.push({ label: t("pro.ceiling.frame"), value: [nameOr(c.frameOptionId, "")] });
    if (c.dropMm > 0)
      rows.push({
        label: t("pro.ceiling.drop"),
        value: [{ n: mm(c.dropMm) }, ` ${t("unit.mm")} · ${t("pro.sheet.clear")} `, { n: mm(dims.heightMm - c.dropMm) }, ` ${t("unit.mm")}`],
      });
  }
  const f = l.floor;
  if (f) {
    if (f.borderMm > 0 || f.pattern !== "PLAIN")
      rows.push({
        label: t("pro.floor.title"),
        value: [
          ...(f.borderMm > 0 ? [`${t("pro.floor.border")} `, { n: mm(f.borderMm) }, ` ${t("unit.mm")} · `] : []),
          `${t(`pro.pattern.${f.pattern}` as StudioKey)} · ${nameOr(f.borderOptionId, t("pro.floor.contrast"))}`,
        ],
      });
    if (f.sillOptionId) rows.push({ label: t("pro.sill.title"), value: [nameOr(f.sillOptionId, "")] });
  }
  const d = l.carDoor;
  if (d) {
    rows.push({
      label: t("pro.door.title"),
      value: [
        t(`pro.doorStyle.${d.style}` as StudioKey),
        ...(d.vision
          ? [` · ${t("pro.door.vision")} `, { n: `${mm(d.vision.widthMm)} × ${mm(d.vision.heightMm)}` }, ` ${t("unit.mm")} · ${t("layout.fromFloor")} `, { n: mm(d.vision.bottomMm) }]
          : []),
        ...(d.frameOptionId ? [` · ${t("pro.door.jamb")}: ${nameOr(d.frameOptionId, "")}`] : []),
      ],
    });
  }
  const g = l.landing;
  if (g) {
    rows.push({
      label: t("pro.landing.frame"),
      value: [`${t(`pro.frame.${g.frame}` as StudioKey)} · ${nameOr(g.frameOptionId, steel)}`],
    });
    rows.push({
      label: t("pro.lop.title"),
      value: [`${t(`pro.lop.${g.lop.style}` as StudioKey)} · ${t(`pro.side.${g.lop.side}` as StudioKey)} · `, { n: mm(g.lop.heightMm) }, ` ${t("unit.mm")}`],
    });
    rows.push({ label: t("pro.indicator.title"), value: [t(`pro.indicator.${g.indicator}` as StudioKey)] });
    if (g.wallOptionId) rows.push({ label: t("pro.landing.wall"), value: [`${nameOr(g.wallOptionId, "")} (${t("pro.sheet.preview")})`] });
  }
  return rows;
}
