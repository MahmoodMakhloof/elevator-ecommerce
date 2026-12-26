"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { personsForLoad } from "@/lib/cabin/engineering";
import { useStudioText } from "@/lib/cabin/studio-i18n";
import type { ElevatorTypeProfile } from "@/lib/cabin/types";
import { useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import { useStudioUiStore } from "@/lib/store/studioUi.store";
import { cn } from "@/lib/utils";
import { fill } from "../tools";
import { useEngineering } from "../useEngineering";
import {
  NumberField,
  PanelNote,
  PanelSection,
  rovingRadioKeyDown,
  rovingTabIndex,
  undoToast,
  useLocalizedName,
} from "./shared";

type Preset = ElevatorTypeProfile["sizePresets"][number];

const MIN_LOAD = 50;
const MAX_LOAD = 10000;

/**
 * Runs a size change and, when the store had to drop a door that no longer
 * fits, says so — the change is one undo step, so Undo brings the door back.
 */
export function useSizeChange() {
  const t = useStudioText();
  return (change: () => void) => {
    const store = useCabinDesignStore.getState();
    const before = store.doors.length;
    change();
    if (useCabinDesignStore.getState().doors.length < before) {
      undoToast(t("size.doorRemoved"), t("action.undo"));
    }
  };
}

const matches = (p: Preset, d: { widthMm: number; depthMm: number; heightMm: number }) =>
  p.widthMm === d.widthMm && p.depthMm === d.depthMm && p.heightMm === d.heightMm;

export function SizePanel() {
  const pro = useStudioUiStore((s) => s.mode === "pro");
  return pro ? <ProSize /> : <SimpleSize />;
}

function SimpleSize() {
  const t = useStudioText();
  const nameOf = useLocalizedName();
  const profile = useCabinDesignStore((s) => s.profile());
  const dimensions = useCabinDesignStore((s) => s.dimensions);
  const applySizePreset = useCabinDesignStore((s) => s.applySizePreset);
  const sizeChange = useSizeChange();
  const activeIndex = profile.sizePresets.findIndex((p) => matches(p, dimensions));
  const anyActive = activeIndex >= 0;

  return (
    <PanelSection title={t("size.presets")}>
      <div
        role="radiogroup"
        aria-label={t("size.presets")}
        onKeyDown={(e) =>
          rovingRadioKeyDown(e, profile.sizePresets.length, activeIndex, (i) =>
            sizeChange(() => applySizePreset(profile.sizePresets[i])),
          )
        }
        className="grid grid-cols-2 gap-2">
        {profile.sizePresets.map((p, i) => {
          const on = matches(p, dimensions);
          const name = nameOf(p);
          const persons = personsForLoad(p.ratedLoadKg);
          return (
            <button
              key={p.code}
              type="button"
              role="radio"
              aria-checked={on}
              tabIndex={rovingTabIndex(i, activeIndex)}
              onClick={() => sizeChange(() => applySizePreset(p))}
              className={cn(
                "relative flex items-center gap-2.5 rounded-lg border p-2.5 text-start transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                on ? "border-primary bg-accent/60 ring-1 ring-primary" : "border-border hover:border-border-strong hover:bg-muted/50",
              )}
            >
              <PresetGlyph preset={p} limits={profile.limits} on={on} />
              <span className="min-w-0 flex-1 text-xs tabular-nums text-muted-foreground">
                <span className="block text-[13px] font-semibold text-foreground">{name}</span>
                <span className="mt-0.5 block whitespace-nowrap">
                  <bdi dir="ltr">
                    {p.widthMm} × {p.depthMm}
                  </bdi>{" "}
                  {t("unit.mm")}
                </span>
                <span className="block">
                  {p.ratedLoadKg} {t("unit.kg")}
                  {/* Most presets are named by their persons already. */}
                  {!new RegExp(`(^|\\D)${persons}(\\D|$)`).test(name) && <> · {fill(t("refs.persons"), { n: persons })}</>}
                </span>
              </span>
              {on && (
                <span aria-hidden className="absolute end-1.5 top-1.5 flex size-4 items-center justify-center rounded-full bg-primary text-primary-foreground">
                  <Check className="size-2.5" strokeWidth={3.5} />
                </span>
              )}
            </button>
          );
        })}
      </div>
      {!anyActive && (
        <PanelNote>
          <span className="font-semibold text-foreground">{t("size.custom")}</span>{" "}
          <span dir="ltr" className="tabular-nums">
            ({dimensions.widthMm} × {dimensions.depthMm} × {dimensions.heightMm})
          </span>
          {" — "}
          {t("size.customHint")}
        </PanelNote>
      )}
    </PanelSection>
  );
}

/** A tiny floor-plan rectangle: the preset's footprint, to scale within the type's limits. */
function PresetGlyph({ preset, limits, on }: { preset: Preset; limits: ElevatorTypeProfile["limits"]; on: boolean }) {
  const box = 34;
  const scale = box / Math.max(limits.maxWidthMm, limits.maxDepthMm);
  const w = Math.max(8, preset.widthMm * scale);
  const d = Math.max(8, preset.depthMm * scale);
  return (
    <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-md bg-muted">
      <span
        className={cn("block rounded-[3px] border-2", on ? "border-primary bg-primary/15" : "border-foreground/40 bg-card")}
        style={{ width: w, height: d }}
      />
    </span>
  );
}

function ProSize() {
  const t = useStudioText();
  const nameOf = useLocalizedName();
  const profile = useCabinDesignStore((s) => s.profile());
  const dimensions = useCabinDesignStore((s) => s.dimensions);
  const applySizePreset = useCabinDesignStore((s) => s.applySizePreset);
  const setDimensions = useCabinDesignStore((s) => s.setDimensions);
  const sizeChange = useSizeChange();
  const l = profile.limits;
  const activeIndex = profile.sizePresets.findIndex((p) => matches(p, dimensions));
  const range = (min: number, max: number) => `${fill(t("size.range"), { min, max })} ${t("unit.mm")}`;

  return (
    <div className="space-y-6">
      <PanelSection title={t("size.presets")}>
        <div
        role="radiogroup"
        aria-label={t("size.presets")}
        onKeyDown={(e) =>
          rovingRadioKeyDown(e, profile.sizePresets.length, activeIndex, (i) =>
            sizeChange(() => applySizePreset(profile.sizePresets[i])),
          )
        }
        className="flex flex-wrap gap-1.5">
        {profile.sizePresets.map((p, i) => {
            const on = matches(p, dimensions);
            return (
              <button
                key={p.code}
                type="button"
                role="radio"
                aria-checked={on}
                tabIndex={rovingTabIndex(i, activeIndex)}
                onClick={() => sizeChange(() => applySizePreset(p))}
                className={cn(
                  "h-8 rounded-md border px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  on ? "border-primary bg-primary text-primary-foreground" : "border-border text-foreground hover:bg-muted",
                )}
              >
                {nameOf(p)}
              </button>
            );
          })}
        </div>
      </PanelSection>

      <PanelSection title={`${t("size.dimensions")} (${t("unit.mm")})`}>
        <div className="grid grid-cols-3 gap-2">
          <NumberField
            label={t("size.width")}
            value={dimensions.widthMm}
            min={l.minWidthMm}
            max={l.maxWidthMm}
            onCommit={(v) => sizeChange(() => setDimensions({ widthMm: v }))}
            hint={range(l.minWidthMm, l.maxWidthMm)}
          />
          <NumberField
            label={t("size.depth")}
            value={dimensions.depthMm}
            min={l.minDepthMm}
            max={l.maxDepthMm}
            onCommit={(v) => sizeChange(() => setDimensions({ depthMm: v }))}
            hint={range(l.minDepthMm, l.maxDepthMm)}
          />
          <NumberField
            label={t("size.height")}
            value={dimensions.heightMm}
            min={l.minHeightMm}
            max={l.maxHeightMm}
            onCommit={(v) => sizeChange(() => setDimensions({ heightMm: v }))}
            hint={range(l.minHeightMm, l.maxHeightMm)}
          />
        </div>
      </PanelSection>

      <RatedLoad />
      <SizeReadout />
    </div>
  );
}

function RatedLoad() {
  const t = useStudioText();
  const profile = useCabinDesignStore((s) => s.profile());
  const ratedLoadKg = useCabinDesignStore((s) => s.ratedLoadKg);
  const setRatedLoad = useCabinDesignStore((s) => s.setRatedLoad);
  const { recommendedLoadKg } = useEngineering();
  const [customOpen, setCustomOpen] = useState(false);

  const inSteps = ratedLoadKg !== null && profile.loadSteps.includes(ratedLoadKg);
  const custom = customOpen || (ratedLoadKg !== null && !inSteps);
  const value = custom ? "custom" : ratedLoadKg === null ? "auto" : String(ratedLoadKg);

  return (
    <PanelSection title={t("size.load")}>
      <Select
        value={value}
        onValueChange={(v) => {
          if (v === "custom") {
            setCustomOpen(true);
            return;
          }
          setCustomOpen(false);
          setRatedLoad(v === "auto" ? null : Number(v));
        }}
      >
        <SelectTrigger aria-label={t("size.load")} className="h-9 px-3">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="auto">{fill(t("size.loadAuto"), { n: recommendedLoadKg })}</SelectItem>
          {profile.loadSteps.map((kg) => (
            <SelectItem key={kg} value={String(kg)}>
              <span className="tabular-nums">
                {kg} {t("unit.kg")}
              </span>
              <span className="ms-2 text-muted-foreground">· {fill(t("refs.persons"), { n: personsForLoad(kg) })}</span>
            </SelectItem>
          ))}
          <SelectItem value="custom">{t("size.loadCustom")}</SelectItem>
        </SelectContent>
      </Select>
      {custom && (
        <NumberField
          label={t("size.loadCustomValue")}
          value={ratedLoadKg ?? recommendedLoadKg}
          min={MIN_LOAD}
          max={MAX_LOAD}
          step={25}
          unit={t("unit.kg")}
          // On auto the field shows the recommended load: typing that same value pins it.
          alwaysCommit={ratedLoadKg === null}
          onCommit={(v) => setRatedLoad(v)}
          hint={`${fill(t("size.range"), { min: MIN_LOAD, max: MAX_LOAD })} ${t("unit.kg")}`}
        />
      )}
    </PanelSection>
  );
}

function SizeReadout() {
  const t = useStudioText();
  const { areaM2, maxAreaForLoadM2, persons } = useEngineering();
  const over = areaM2 > maxAreaForLoadM2 + 0.005;
  const tiles = [
    { label: t("eng.area"), value: `${areaM2.toFixed(2)} ${t("unit.m2")}`, warn: over },
    { label: t("size.maxArea"), value: `${maxAreaForLoadM2.toFixed(2)} ${t("unit.m2")}` },
    { label: t("size.persons"), value: String(persons) },
  ];
  return (
    <dl className="grid grid-cols-3 gap-2" aria-live="polite">
      {tiles.map((tile) => (
        <div key={tile.label} className="rounded-md border border-border bg-muted/40 px-2.5 py-2">
          <dt className="text-xs text-muted-foreground">{tile.label}</dt>
          <dd className={cn("mt-0.5 text-sm font-semibold tabular-nums", tile.warn ? "text-destructive" : "text-foreground")}>
            {tile.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
