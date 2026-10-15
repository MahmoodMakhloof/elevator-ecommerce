"use client";

import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { wallLengthMm, type WallId } from "@/lib/cabin/geometry";
import type { CabinLayout, FeaturePanelPlacement } from "@/lib/cabin/layout";
import {
  FEATURE_PANELS_MAX,
  featurePanelsOf,
  HANDRAIL_DIAMETER_MAX,
  HANDRAIL_DIAMETER_MIN,
  HANDRAIL_ENDS,
  HANDRAIL_PROFILES,
  HANDRAIL_STYLE_DEFAULT,
  ledEdgesOf,
  MIRROR_FRAMES,
  MIRROR_RADIUS_MAX,
  MIRROR_SHAPES,
  MIRROR_STYLE_DEFAULT,
  MIRROR_TINTS,
  MIRRORS_MAX,
  type MirrorShape,
} from "@/lib/cabin/layout-pro";
import { groupForSlot } from "@/lib/cabin/slots";
import { useStudioText, type StudioKey } from "@/lib/cabin/studio-i18n";
import { useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import { cn } from "@/lib/utils";
import { fill } from "../tools";
import { OptionSwatchGrid, SwatchFace } from "./OptionSwatchGrid";
import { ProGroup } from "./ProGroup";
import {
  NumberField,
  OffsetSlider,
  PanelNote,
  Segmented,
  ToggleRow,
  WallPicker,
  rovingRadioKeyDown,
  rovingTabIndex,
  useLocalizedName,
} from "./shared";

const chip = (on: boolean) =>
  cn(
    "inline-flex h-8 items-center justify-center rounded-md border px-3 text-xs font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
    on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-foreground hover:bg-muted",
  );

/* -------------------------------------------------------------- handrail */

/** Pro: the handrail's profile, size, finish, how its ends finish and whether it wraps the corners. */
export function HandrailStyleGroup({ layout }: { layout: CabinLayout }) {
  const t = useStudioText();
  const catalog = useCabinDesignStore((s) => s.catalog);
  const selections = useCabinDesignStore((s) => s.selections);
  const store = useCabinDesignStore.getState();
  const style = layout.handrailStyle ?? null;
  const shown = style ?? HANDRAIL_STYLE_DEFAULT;
  const wallGroup = groupForSlot(catalog, "WALL");
  const railGroup = groupForSlot(catalog, "HANDRAIL");
  const railOption = railGroup?.options.find((o) => o.id === selections[railGroup.id]?.[0]);
  const issues = store.layoutIssues().filter((i) => i.code === "HANDRAIL_WRAP");
  return (
    <ProGroup
      id="handrail-style"
      title={t("pro.handrail.title")}
      summary={style ? `${t(`pro.profile.${shown.profile}` as StudioKey)} · Ø ${shown.diameterMm} ${t("unit.mm")}` : t("pro.handrail.asOption")}
    >
      <div className="space-y-1.5">
        <span className="text-xs font-medium text-muted-foreground">{t("pro.handrail.profile")}</span>
        <Segmented
          label={t("pro.handrail.profile")}
          value={style ? shown.profile : null}
          onChange={(profile) => store.setHandrailStyle({ profile })}
          options={HANDRAIL_PROFILES.map((v) => ({ value: v, label: t(`pro.profile.${v}` as StudioKey) }))}
        />
      </div>
      <NumberField
        label={shown.profile === "FLAT" ? t("pro.handrail.barHeight") : t("pro.handrail.diameter")}
        value={shown.diameterMm}
        min={HANDRAIL_DIAMETER_MIN}
        max={HANDRAIL_DIAMETER_MAX}
        step={1}
        unit={t("unit.mm")}
        alwaysCommit={!style}
        onCommit={(diameterMm) => store.setHandrailStyle({ diameterMm })}
      />
      <div className="space-y-1.5">
        <span className="text-xs font-medium text-muted-foreground">{t("pro.handrail.ends")}</span>
        <Segmented
          label={t("pro.handrail.ends")}
          value={style ? shown.ends : null}
          onChange={(ends) => store.setHandrailStyle({ ends })}
          options={HANDRAIL_ENDS.map((v) => ({ value: v, label: t(`pro.ends.${v}` as StudioKey) }))}
        />
      </div>
      <ToggleRow label={t("pro.handrail.wrap")} hint={t("pro.handrail.wrapHint")} checked={shown.wrapCorners && !!style} onChange={(wrapCorners) => store.setHandrailStyle({ wrapCorners })} />
      {issues.map((issue, i) => (
        <p key={i} className="text-[11px] text-warning">
          {t("pro.handrail.noCorner")}
        </p>
      ))}
      {wallGroup && (
        <div className="space-y-1.5">
          <span className="text-xs font-medium text-muted-foreground">{t("pro.handrail.finish")}</span>
          <OptionSwatchGrid
            group={wallGroup}
            label={t("pro.handrail.finish")}
            variant="compact"
            value={shown.optionId}
            onChoose={(optionId) => store.setHandrailStyle({ optionId })}
            noneLabel={t("pro.handrail.asOption")}
            noneOption={railOption}
          />
        </div>
      )}
      {style && (
        <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => store.setHandrailStyle(null)}>
          {t("pro.reset")}
        </Button>
      )}
    </ProGroup>
  );
}

/* ---------------------------------------------------------------- mirror */

/** A small outline of each mirror shape. */
function ShapeGlyph({ shape }: { shape: MirrorShape }) {
  const common = "fill-[#dfe7ee] stroke-muted-foreground";
  return (
    <svg viewBox="0 0 32 40" aria-hidden className="h-8 w-7">
      {shape === "RECT" && <rect x="5" y="8" width="22" height="24" className={common} strokeWidth="1.2" />}
      {shape === "ROUNDED" && <rect x="5" y="8" width="22" height="24" rx="6" className={common} strokeWidth="1.2" />}
      {shape === "ARCH" && <path d="M5 34 V17 A11 11 0 0 1 27 17 V34 Z" className={common} strokeWidth="1.2" />}
      {shape === "FULL_HEIGHT" && <rect x="7" y="2" width="18" height="36" className={common} strokeWidth="1.2" />}
      {shape === "STRIP" && <rect x="12" y="4" width="8" height="32" className={common} strokeWidth="1.2" />}
    </svg>
  );
}

/** Both modes: the mirror's shape (a common choice, so Simple has it too). */
export function MirrorShapePicker({ layout }: { layout: CabinLayout }) {
  const t = useStudioText();
  const store = useCabinDesignStore.getState();
  const shape = layout.mirrorStyle?.shape ?? "RECT";
  const current = MIRROR_SHAPES.indexOf(shape);
  return (
    <div className="space-y-1.5">
      <span className="text-xs font-medium text-muted-foreground">{t("pro.mirror.shape")}</span>
      <div
        role="radiogroup"
        aria-label={t("pro.mirror.shape")}
        onKeyDown={(e) => rovingRadioKeyDown(e, MIRROR_SHAPES.length, current, (i) => store.setMirrorStyle({ shape: MIRROR_SHAPES[i] }))}
        className="grid grid-cols-5 gap-1.5"
      >
        {MIRROR_SHAPES.map((s, i) => {
          const on = s === shape;
          return (
            <button
              key={s}
              type="button"
              role="radio"
              aria-checked={on}
              tabIndex={rovingTabIndex(i, current)}
              title={t(`pro.shape.${s}` as StudioKey)}
              onClick={() => store.setMirrorStyle({ shape: s })}
              className={cn(
                "flex min-w-0 flex-col items-center gap-0.5 rounded-md border px-1 py-1.5 text-[10px] font-medium leading-tight outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                on ? "border-primary bg-accent text-foreground ring-1 ring-primary" : "border-border bg-card text-muted-foreground hover:text-foreground",
              )}
            >
              <ShapeGlyph shape={s} />
              <span className="w-full truncate text-center">{t(`pro.shape.${s}` as StudioKey)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Pro: corner radius, frame and tint (every mirror), and a second mirror. */
export function MirrorProGroups({ layout }: { layout: CabinLayout }) {
  const t = useStudioText();
  const dims = useCabinDesignStore((s) => s.dimensions);
  const store = useCabinDesignStore.getState();
  const style = layout.mirrorStyle ?? MIRROR_STYLE_DEFAULT;
  const second = layout.extraMirrors?.[0] ?? null;
  return (
    <div className="space-y-2">
      <ProGroup id="mirror-style" title={t("pro.mirror.style")} summary={`${t(`pro.mirrorFrame.${style.frame}` as StudioKey)} · ${t(`pro.tint.${style.tint}` as StudioKey)}`}>
        {style.shape === "ROUNDED" && (
          <NumberField label={t("pro.mirror.radius")} value={style.radiusMm} min={0} max={MIRROR_RADIUS_MAX} step={5} unit={t("unit.mm")} onCommit={(radiusMm) => store.setMirrorStyle({ radiusMm })} />
        )}
        <div className="space-y-1.5">
          <span className="text-xs font-medium text-muted-foreground">{t("pro.mirror.frame")}</span>
          <Segmented label={t("pro.mirror.frame")} value={style.frame} onChange={(frame) => store.setMirrorStyle({ frame })} options={MIRROR_FRAMES.map((v) => ({ value: v, label: t(`pro.mirrorFrame.${v}` as StudioKey) }))} />
        </div>
        <div className="space-y-1.5">
          <span className="text-xs font-medium text-muted-foreground">{t("pro.mirror.tint")}</span>
          <Segmented label={t("pro.mirror.tint")} value={style.tint} onChange={(tint) => store.setMirrorStyle({ tint })} options={MIRROR_TINTS.map((v) => ({ value: v, label: t(`pro.tint.${v}` as StudioKey) }))} />
        </div>
      </ProGroup>
      <ProGroup id="mirror-second" title={t("pro.mirror.second")} summary={second ? t(`wall.${second.wall}` as StudioKey) : fill(t("pro.mirror.upTo"), { n: MIRRORS_MAX })}>
        {second ? (
          <>
            <WallPicker
              label={t("layout.wall")}
              value={second.wall}
              onChange={(wall) => store.updateMirror(1, { wall, offsetMm: Math.max(0, Math.round((wallLengthMm(wall, dims) - second.widthMm) / 2)) })}
            />
            <OffsetSlider
              label={t("layout.position")}
              value={second.offsetMm}
              min={0}
              max={Math.max(0, wallLengthMm(second.wall, dims) - second.widthMm)}
              onMove={(offsetMm) => store.updateMirror(1, { offsetMm }, { checkpoint: false })}
            />
            <div className="grid grid-cols-3 gap-2">
              <NumberField label={t("layout.width")} value={second.widthMm} min={200} max={wallLengthMm(second.wall, dims)} unit={t("unit.mm")} onCommit={(widthMm) => store.updateMirror(1, { widthMm })} />
              <NumberField label={t("layout.height")} value={second.heightMm} min={200} max={dims.heightMm} unit={t("unit.mm")} onCommit={(heightMm) => store.updateMirror(1, { heightMm })} />
              <NumberField label={t("layout.fromFloor")} value={second.bottomMm} min={0} max={dims.heightMm - 200} unit={t("unit.mm")} onCommit={(bottomMm) => store.updateMirror(1, { bottomMm })} />
            </div>
            <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs text-destructive" onClick={store.removeExtraMirror}>
              <Trash2 aria-hidden className="size-3.5" />
              {t("pro.mirror.removeSecond")}
            </Button>
          </>
        ) : (
          <Button type="button" size="sm" variant="outline" className="h-8 w-full text-xs" onClick={() => store.addMirror()}>
            <Plus aria-hidden className="size-3.5" />
            {t("pro.mirror.addSecond")}
          </Button>
        )}
      </ProGroup>
    </div>
  );
}

/* --------------------------------------------------------- feature panels */

/**
 * Feature (accent) panels. Simple: one panel on/off, its wall, finish and
 * LED, as before. Pro: up to four on any walls, each with its exact place,
 * size (full height or a band) and which edges carry LED.
 */
export function FeaturePanelsSection({ layout, pro }: { layout: CabinLayout; pro: boolean }) {
  const t = useStudioText();
  const store = useCabinDesignStore.getState();
  const panels = featurePanelsOf(layout);
  const shown = pro ? panels : panels.slice(0, 1);
  return (
    <section className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">{t("layout.panel")}</h3>
        {pro ? (
          <span className="text-[11px] tabular-nums text-muted-foreground" dir="ltr">
            {panels.length} / {FEATURE_PANELS_MAX}
          </span>
        ) : (
          <button
            type="button"
            aria-pressed={panels.length > 0}
            className={chip(panels.length > 0)}
            onClick={() => (panels.length ? store.setLayout({ featurePanels: [], featurePanel: null }) : store.addFeaturePanel())}
          >
            {panels.length ? t("layout.on") : t("layout.add")}
          </button>
        )}
      </div>
      {!shown.length && <PanelNote>{t("layout.panelHint")}</PanelNote>}
      <div className="space-y-2">
        {shown.map((p, i) =>
          pro ? (
            <ProGroup
              key={i}
              id={`feature-panel:${i}`}
              defaultOpen={i === panels.length - 1}
              title={fill(t("pro.panel.n"), { n: i + 1 })}
              summary={`${t(`wall.${p.wall}` as StudioKey)} · ${p.widthMm} ${t("unit.mm")}${p.heightMm != null ? ` × ${p.heightMm}` : ` · ${t("pro.panel.full")}`}`}
            >
              <FeaturePanelEditor panel={p} index={i} layout={layout} pro />
            </ProGroup>
          ) : (
            <FeaturePanelEditor key={i} panel={p} index={i} layout={layout} pro={false} />
          ),
        )}
      </div>
      {pro && panels.length < FEATURE_PANELS_MAX && (
        <Button type="button" size="sm" variant="outline" className="h-8 w-full text-xs" onClick={() => store.addFeaturePanel()}>
          <Plus aria-hidden className="size-3.5" />
          {t("pro.panel.add")}
        </Button>
      )}
      {shown.length > 0 && <PanelNote>{t("layout.panelPrice")}</PanelNote>}
    </section>
  );
}

function FeaturePanelEditor({ panel: p, index, layout, pro }: { panel: FeaturePanelPlacement; index: number; layout: CabinLayout; pro: boolean }) {
  const t = useStudioText();
  const nameOf = useLocalizedName();
  const dims = useCabinDesignStore((s) => s.dimensions);
  const catalog = useCabinDesignStore((s) => s.catalog);
  const store = useCabinDesignStore.getState();
  const wallGroup = groupForSlot(catalog, "WALL");
  const len = wallLengthMm(p.wall, dims);
  const set = (patch: Partial<FeaturePanelPlacement>) => store.updateFeaturePanel(index, patch);
  const edges = ledEdgesOf(p);
  const full = p.heightMm == null;
  return (
    <div className="space-y-3">
      <WallPicker label={t("layout.wall")} value={p.wall} onChange={(wall: WallId) => set({ wall, offsetMm: Math.max(0, Math.round((wallLengthMm(wall, dims) - p.widthMm) / 2)) })} />
      {pro && (
        <>
          <OffsetSlider label={t("layout.position")} value={p.offsetMm} min={0} max={Math.max(0, len - p.widthMm)} onMove={(offsetMm) => store.updateFeaturePanel(index, { offsetMm }, { checkpoint: false })} />
          <NumberField label={t("layout.width")} value={p.widthMm} min={200} max={len} unit={t("unit.mm")} onCommit={(widthMm) => set({ widthMm })} />
          <ToggleRow
            label={t("pro.panel.fullHeight")}
            checked={full}
            onChange={(on) => set(on ? { bottomMm: null, heightMm: null } : { bottomMm: Math.max(layout.skirtingMm, 900), heightMm: Math.min(1000, dims.heightMm - 1000) })}
          />
          {!full && (
            <div className="grid grid-cols-2 gap-2">
              <NumberField label={t("layout.height")} value={p.heightMm ?? 0} min={200} max={dims.heightMm} unit={t("unit.mm")} onCommit={(heightMm) => set({ heightMm })} />
              <NumberField label={t("layout.fromFloor")} value={p.bottomMm ?? layout.skirtingMm} min={0} max={dims.heightMm - 200} unit={t("unit.mm")} onCommit={(bottomMm) => set({ bottomMm })} />
            </div>
          )}
        </>
      )}
      <div role="radiogroup" aria-label={t("layout.panelFinish")} className="grid grid-cols-6 gap-1.5">
        <button
          type="button"
          role="radio"
          aria-checked={p.optionId === null}
          aria-label={t("layout.contrast")}
          title={t("layout.contrast")}
          onClick={() => set({ optionId: null })}
          className={cn("aspect-square rounded-md border bg-[#3a3d42] outline-none focus-visible:ring-2 focus-visible:ring-ring", p.optionId === null ? "ring-2 ring-ring ring-offset-2 ring-offset-card" : "border-border-strong/60")}
        />
        {(wallGroup?.options ?? []).slice(0, 23).map((o) => (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={p.optionId === o.id}
            aria-label={nameOf(o)}
            title={nameOf(o)}
            onClick={() => set({ optionId: o.id })}
            className={cn("rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring", p.optionId === o.id && "ring-2 ring-ring ring-offset-2 ring-offset-card")}
          >
            <SwatchFace option={o} className="block aspect-square w-full overflow-hidden rounded-md border border-border-strong/60" />
          </button>
        ))}
      </div>
      {pro ? (
        <div role="group" aria-label={t("pro.panel.led")} className="space-y-1.5">
          <span className="text-xs font-medium text-muted-foreground">{t("pro.panel.led")}</span>
          <div className="flex flex-wrap gap-1.5">
            {(["sides", "top", "bottom"] as const).map((edge) => (
              <button key={edge} type="button" aria-pressed={edges[edge]} className={chip(edges[edge])} onClick={() => set({ ledEdges: { ...edges, [edge]: !edges[edge] } })}>
                {t(`pro.edge.${edge}` as StudioKey)}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <label className="flex items-center gap-2 text-xs font-medium text-foreground">
          <input type="checkbox" checked={p.led} onChange={(e) => set({ led: e.target.checked, ...(p.ledEdges ? { ledEdges: { ...edges, sides: e.target.checked } } : {}) })} className="size-4 accent-[hsl(var(--primary))]" />
          {t("layout.led")}
        </label>
      )}
      {pro && (
        <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs text-destructive" onClick={() => store.removeFeaturePanel(index)}>
          <Trash2 aria-hidden className="size-3.5" />
          {t("pro.panel.remove")}
        </Button>
      )}
    </div>
  );
}
