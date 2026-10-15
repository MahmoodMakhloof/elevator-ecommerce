"use client";

import { CheckCircle2, RotateCcw } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { wallLengthMm, WALLS, type WallId } from "@/lib/cabin/geometry";
import { HANDRAIL_RECOMMENDED_MM, type CabinLayout } from "@/lib/cabin/layout";
import { groupForSlot } from "@/lib/cabin/slots";
import { useStudioText } from "@/lib/cabin/studio-i18n";
import { useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import { useStudioUiStore, type StudioFocusTarget } from "@/lib/store/studioUi.store";
import { cn } from "@/lib/utils";
import { fill } from "../tools";
import { OptionSwatchGrid, SwatchFace } from "./OptionSwatchGrid";
import {
  IssueRow,
  NumberField,
  OffsetSlider,
  PanelNote,
  PanelSection,
  WallPicker,
  useLocalizedName,
  useStudioFocus,
} from "./shared";

/** A section a click on the cabin can bring into view (outlined while focused). */
function Focusable({ target, children }: { target: StudioFocusTarget; children: ReactNode }) {
  const { ref, focused } = useStudioFocus<HTMLDivElement>(target);
  return (
    <div ref={ref} className={cn("scroll-mt-4 rounded-lg", focused && "ring-2 ring-electric/40 ring-offset-4 ring-offset-card")}>
      {children}
    </div>
  );
}

const chip = (on: boolean) =>
  cn(
    "inline-flex h-8 items-center justify-center rounded-md border px-3 text-xs font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
    on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-foreground hover:bg-muted",
  );

/**
 * Where the cabin's fixtures go: the handrails, the mirror, a feature panel and
 * the skirting. Every problem the placement rules find is listed first, each
 * with a one-click fix; Simple offers presets, Pro exact millimetres.
 */
export function LayoutPanel() {
  const t = useStudioText();
  const pro = useStudioUiStore((s) => s.mode === "pro");
  // Subscribing to these re-renders the panel when the placement or the car changes.
  useCabinDesignStore((s) => s.layout);
  useCabinDesignStore((s) => s.doors);
  useCabinDesignStore((s) => s.cop);
  useCabinDesignStore((s) => s.dimensions);
  useCabinDesignStore((s) => s.selections);
  const store = useCabinDesignStore.getState();
  // Only a placement the customer made can be reset (design choices stay).
  const custom = useCabinDesignStore((s) => s.layout !== null && s.layoutPlaced);
  const layout = store.effectiveLayout();
  const ctx = store.layoutContext();
  const issues = store.layoutIssues();

  return (
    <div className="space-y-6">
      <section aria-live="polite" className="space-y-2">
        {issues.length === 0 ? (
          <p className="flex items-center gap-2 rounded-lg border border-success/30 bg-success-soft px-3 py-2 text-xs font-medium text-success">
            <CheckCircle2 aria-hidden className="size-4" />
            {t("layout.allGood")}
          </p>
        ) : (
          issues.map((issue, i) => <IssueRow key={`${issue.code}-${i}`} issue={issue} />)
        )}
        {custom && (
          <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={store.resetLayout}>
            <RotateCcw aria-hidden className="size-3.5" />
            {t("layout.reset")}
          </Button>
        )}
      </section>

      <Focusable target="HANDRAIL">
        <HandrailSection layout={layout} pro={pro} enabled={ctx.hasHandrail} />
      </Focusable>
      <Focusable target="MIRROR">
        <MirrorSection layout={layout} pro={pro} enabled={ctx.hasMirror} />
      </Focusable>
      <Focusable target="FEATURE_PANEL">
        <FeaturePanelSection layout={layout} pro={pro} />
      </Focusable>
      <Focusable target="SKIRTING">
        <SkirtingSection layout={layout} pro={pro} />
      </Focusable>
    </div>
  );
}

function HandrailSection({ layout, pro, enabled }: { layout: CabinLayout; pro: boolean; enabled: boolean }) {
  const t = useStudioText();
  const setLayout = useCabinDesignStore((s) => s.setLayout);
  if (!enabled) {
    return (
      <PanelSection title={t("layout.handrail")}>
        <PanelNote>{t("layout.handrailOff")}</PanelNote>
      </PanelSection>
    );
  }
  const walls = layout.handrail.walls;
  const toggle = (wall: WallId) =>
    setLayout({ handrail: { ...layout.handrail, walls: walls.includes(wall) ? walls.filter((w) => w !== wall) : [...walls, wall] } });
  return (
    <PanelSection title={t("layout.handrail")}>
      <div className="space-y-3">
        <div role="group" aria-label={t("layout.handrailWalls")} className="grid grid-cols-4 gap-1.5">
          {WALLS.map((wall) => (
            <button
              key={wall}
              type="button"
              aria-pressed={walls.includes(wall)}
              // A chosen handrail is always on at least one wall.
              disabled={walls.length === 1 && walls[0] === wall}
              className={cn(chip(walls.includes(wall)), "disabled:cursor-not-allowed")}
              onClick={() => toggle(wall)}
            >
              {t(`wall.${wall}`)}
            </button>
          ))}
        </div>
        {pro ? (
          <NumberField
            label={t("layout.handrailHeight")}
            value={layout.handrail.heightMm}
            min={600}
            max={1300}
            unit={t("unit.mm")}
            hint={fill(t("layout.recommended"), { n: HANDRAIL_RECOMMENDED_MM })}
            onCommit={(v) => setLayout({ handrail: { ...layout.handrail, heightMm: v } })}
          />
        ) : (
          <div role="group" aria-label={t("layout.handrailHeight")} className="flex gap-1.5">
            {[850, 900, 1000].map((h) => (
              <button key={h} type="button" aria-pressed={layout.handrail.heightMm === h} className={chip(layout.handrail.heightMm === h)} onClick={() => setLayout({ handrail: { ...layout.handrail, heightMm: h } })}>
                <bdi dir="ltr">{h}</bdi>&nbsp;{t("unit.mm")}
              </button>
            ))}
          </div>
        )}
      </div>
    </PanelSection>
  );
}

function MirrorSection({ layout, pro, enabled }: { layout: CabinLayout; pro: boolean; enabled: boolean }) {
  const t = useStudioText();
  const setLayout = useCabinDesignStore((s) => s.setLayout);
  const dims = useCabinDesignStore((s) => s.dimensions);
  const m = layout.mirror;
  if (!enabled || !m) {
    return (
      <PanelSection title={t("layout.mirror")}>
        <PanelNote>{t("layout.mirrorOff")}</PanelNote>
      </PanelSection>
    );
  }
  const len = wallLengthMm(m.wall, dims);
  const set = (patch: Partial<typeof m>) => setLayout({ mirror: { ...m, ...patch } });
  return (
    <PanelSection title={t("layout.mirror")}>
      <div className="space-y-3">
        <WallPicker label={t("layout.wall")} value={m.wall} onChange={(wall) => set({ wall, offsetMm: Math.max(0, Math.round((wallLengthMm(wall, dims) - m.widthMm) / 2)) })} />
        {pro ? (
          <>
            <OffsetSlider label={t("layout.position")} value={m.offsetMm} min={0} max={Math.max(0, len - m.widthMm)} onMove={(v) => set({ offsetMm: v })} />
            <div className="grid grid-cols-3 gap-2">
              <NumberField label={t("layout.width")} value={m.widthMm} min={200} max={len} unit={t("unit.mm")} onCommit={(v) => set({ widthMm: v })} />
              <NumberField label={t("layout.height")} value={m.heightMm} min={200} max={dims.heightMm} unit={t("unit.mm")} onCommit={(v) => set({ heightMm: v })} />
              <NumberField label={t("layout.fromFloor")} value={m.bottomMm} min={0} max={dims.heightMm - 200} unit={t("unit.mm")} onCommit={(v) => set({ bottomMm: v })} />
            </div>
          </>
        ) : (
          <div role="group" aria-label={t("layout.size")} className="flex gap-1.5">
            {(
              [
                ["layout.sizeHalf", 0.5],
                ["layout.sizeWide", 0.75],
                ["layout.sizeFull", 0.92],
              ] as const
            ).map(([key, k]) => {
              const width = Math.round(len * k);
              const on = Math.abs(m.widthMm - width) < 20;
              return (
                <button key={key} type="button" aria-pressed={on} className={chip(on)} onClick={() => set({ widthMm: width, offsetMm: Math.round((len - width) / 2) })}>
                  {t(key)}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </PanelSection>
  );
}

function FeaturePanelSection({ layout, pro }: { layout: CabinLayout; pro: boolean }) {
  const t = useStudioText();
  const nameOf = useLocalizedName();
  const setLayout = useCabinDesignStore((s) => s.setLayout);
  const dims = useCabinDesignStore((s) => s.dimensions);
  const catalog = useCabinDesignStore((s) => s.catalog);
  const p = layout.featurePanel;
  const wallGroup = groupForSlot(catalog, "WALL");

  const enable = () => {
    const wall: WallId = layout.mirror?.wall === "BACK" ? "LEFT" : "BACK";
    const len = wallLengthMm(wall, dims);
    const width = Math.round(Math.min(700, len * 0.5));
    setLayout({ featurePanel: { wall, widthMm: width, offsetMm: Math.round((len - width) / 2), optionId: null, led: true } });
  };

  return (
    <PanelSection
      title={t("layout.panel")}
      aside={
        <button type="button" aria-pressed={!!p} className={chip(!!p)} onClick={() => (p ? setLayout({ featurePanel: null }) : enable())}>
          {p ? t("layout.on") : t("layout.add")}
        </button>
      }
    >
      {!p ? (
        <PanelNote>{t("layout.panelHint")}</PanelNote>
      ) : (
        <div className="space-y-3">
          <WallPicker
            label={t("layout.wall")}
            value={p.wall}
            onChange={(wall) => setLayout({ featurePanel: { ...p, wall, offsetMm: Math.max(0, Math.round((wallLengthMm(wall, dims) - p.widthMm) / 2)) } })}
          />
          {pro && (
            <>
              <OffsetSlider
                label={t("layout.position")}
                value={p.offsetMm}
                min={0}
                max={Math.max(0, wallLengthMm(p.wall, dims) - p.widthMm)}
                onMove={(v) => setLayout({ featurePanel: { ...p, offsetMm: v } })}
              />
              <NumberField
                label={t("layout.width")}
                value={p.widthMm}
                min={200}
                max={wallLengthMm(p.wall, dims)}
                unit={t("unit.mm")}
                onCommit={(v) => setLayout({ featurePanel: { ...p, widthMm: v } })}
              />
            </>
          )}
          <div role="radiogroup" aria-label={t("layout.panelFinish")} className="grid grid-cols-4 gap-1.5">
            <button
              type="button"
              role="radio"
              aria-checked={p.optionId === null}
              aria-label={t("layout.contrast")}
              title={t("layout.contrast")}
              onClick={() => setLayout({ featurePanel: { ...p, optionId: null } })}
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
                onClick={() => setLayout({ featurePanel: { ...p, optionId: o.id } })}
                className={cn("rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring", p.optionId === o.id && "ring-2 ring-ring ring-offset-2 ring-offset-card")}
              >
                <SwatchFace option={o} className="block aspect-square w-full overflow-hidden rounded-md border border-border-strong/60" />
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2 text-xs font-medium text-foreground">
            <input type="checkbox" checked={p.led} onChange={(e) => setLayout({ featurePanel: { ...p, led: e.target.checked } })} className="size-4 accent-[hsl(var(--primary))]" />
            {t("layout.led")}
          </label>
          <PanelNote>{t("layout.panelPrice")}</PanelNote>
        </div>
      )}
    </PanelSection>
  );
}

/** The kick plate's look when no finish is chosen: brushed steel. */
const STEEL_SKIRTING = { id: "", groupId: "", code: "STAINLESS_BRUSHED", name: "Brushed steel", sortOrder: 0 };

function SkirtingSection({ layout, pro }: { layout: CabinLayout; pro: boolean }) {
  const t = useStudioText();
  const setLayout = useCabinDesignStore((s) => s.setLayout);
  const setSkirtingFinish = useCabinDesignStore((s) => s.setSkirtingFinish);
  const catalog = useCabinDesignStore((s) => s.catalog);
  const wallGroup = groupForSlot(catalog, "WALL");
  return (
    <PanelSection title={t("layout.skirting")}>
      {pro ? (
        <div className="space-y-3">
          <NumberField label={t("layout.skirtingHeight")} value={layout.skirtingMm} min={0} max={250} unit={t("unit.mm")} onCommit={(v) => setLayout({ skirtingMm: v })} />
          {wallGroup && wallGroup.options.length > 0 && layout.skirtingMm > 0 && (
            <div className="space-y-1.5">
              <span className="text-xs font-medium text-muted-foreground">{t("skirting.finish")}</span>
              <OptionSwatchGrid
                group={wallGroup}
                label={t("skirting.finish")}
                variant="compact"
                value={layout.skirtingOptionId ?? null}
                onChoose={setSkirtingFinish}
                noneLabel={t("skirting.default")}
                noneOption={STEEL_SKIRTING}
              />
            </div>
          )}
        </div>
      ) : (
        <div role="group" aria-label={t("layout.skirtingHeight")} className="flex gap-1.5">
          {[0, 100, 150].map((h) => (
            <button key={h} type="button" aria-pressed={layout.skirtingMm === h} className={chip(layout.skirtingMm === h)} onClick={() => setLayout({ skirtingMm: h })}>
              {h === 0 ? t("layout.none") : <><bdi dir="ltr">{h}</bdi>&nbsp;{t("unit.mm")}</>}
            </button>
          ))}
        </div>
      )}
    </PanelSection>
  );
}
