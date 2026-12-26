"use client";

import { useMemo, useState } from "react";
import useSWR from "swr";
import { Check, LayoutTemplate, Sparkles, Star, Users } from "lucide-react";
import { CabinDrawing } from "@/components/cabin/CabinDrawing";
import { CabinIllustration } from "@/components/cabin/CabinIllustration";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiClient } from "@/lib/api/client";
import { appearanceOf } from "@/lib/cabin/appearance";
import { planSheet } from "@/lib/cabin/drawings";
import { personsForLoad, recommendedLoadForArea } from "@/lib/cabin/engineering";
import { COP_WIDTH_MM } from "@/lib/cabin/geometry";
import { groupForSlot } from "@/lib/cabin/slots";
import { useStudioText } from "@/lib/cabin/studio-i18n";
import { useCabinStyles } from "@/lib/cabin/styles";
import type { CabinCatalog, CabinModel, CabinStyle } from "@/lib/cabin/types";
import { useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import { useStudioUiStore } from "@/lib/store/studioUi.store";
import { cn } from "@/lib/utils";
import { fill } from "../tools";
import { PanelNote, rovingRadioKeyDown, rovingTabIndex, useLocalizedName } from "./shared";
import { RealisticThumb } from "../immersive/RealisticThumb";

export interface ReferenceGridProps {
  /** Called when a model is picked. `finishesOnly` is only ever true in Pro. */
  onUse: (model: CabinModel, finishesOnly: boolean) => void;
  /** "Start from scratch". */
  onScratch: () => void;
  /** The card grid's columns. */
  gridClassName?: string;
  /**
   * Horizontal bleed of the style chips, matching the container's padding so
   * the chip strip scrolls edge to edge.
   */
  chipsClassName?: string;
  /** Show the "Start from scratch" link under the grid (the empty state always offers it). */
  showScratch?: boolean;
}

/**
 * Montra's reference designs for the active elevator type, filterable by
 * style. Shared by the References panel and the first-visit start screen.
 */
export function ReferenceGrid({
  onUse,
  onScratch,
  gridClassName = "sm:grid-cols-2 lg:grid-cols-1",
  chipsClassName = "-mx-5 px-5",
  showScratch = true,
}: ReferenceGridProps) {
  const t = useStudioText();
  const nameOf = useLocalizedName();
  const elevatorType = useCabinDesignStore((s) => s.elevatorType);
  const storeModels = useCabinDesignStore((s) => s.models);
  const { styles } = useCabinStyles();
  const [style, setStyle] = useState<string | null>(null);

  const { data, isLoading } = useSWR(["cabin-models", elevatorType], () =>
    apiClient.getCabinModels({ type: elevatorType }),
  );
  const models = useMemo(
    () => data ?? (storeModels ?? []).filter((m) => (m.elevatorType ?? "PASSENGER") === elevatorType),
    [data, storeModels, elevatorType],
  );
  const shown = useMemo(
    () =>
      models
        .filter((m) => !style || m.styleCode === style)
        .sort((a, b) => Number(!!b.isFeatured) - Number(!!a.isFeatured)),
    [models, style],
  );
  // Only offer chips for styles this type actually has designs in.
  const usedStyles = styles.filter((s) => models.some((m) => m.styleCode === s.code));

  if (isLoading && !models.length) return <ReferenceSkeleton gridClassName={gridClassName} />;

  if (!models.length) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-border-strong px-6 py-10 text-center">
        <span className="flex size-10 items-center justify-center rounded-full bg-accent text-primary">
          <LayoutTemplate className="size-5" aria-hidden />
        </span>
        <p className="text-sm font-semibold text-foreground">{t("refs.empty")}</p>
        <p className="max-w-60 text-xs text-muted-foreground">{t("refs.emptyHint")}</p>
        <Button type="button" size="sm" variant="outline" onClick={onScratch}>
          <Sparkles className="size-4" aria-hidden />
          {t("refs.scratch")}
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {usedStyles.length > 1 && (
        <StyleChips
          chips={[
            { code: null, label: t("refs.all"), accent: null },
            ...usedStyles.map((s) => ({ code: s.code, label: nameOf(s), accent: s.accent })),
          ]}
          value={style}
          onChange={setStyle}
          label={t("refs.styles")}
          className={chipsClassName}
        />
      )}

      {shown.length === 0 ? (
        <PanelNote>{t("refs.noMatch")}</PanelNote>
      ) : (
        <ul className={cn("grid gap-3", gridClassName)}>
          {shown.map((m) => (
            <ModelCard key={m.id} model={m} styles={styles} onUse={onUse} />
          ))}
        </ul>
      )}

      {showScratch && (
        <div className="flex justify-center pt-1">
          <Button type="button" size="sm" variant="ghost" className="text-xs text-muted-foreground" onClick={onScratch}>
            <Sparkles className="size-3.5" aria-hidden />
            {t("refs.scratch")}
          </Button>
        </div>
      )}
    </div>
  );
}

function StyleChips({
  chips,
  value,
  onChange,
  label,
  className,
}: {
  chips: Array<{ code: string | null; label: string; accent: string | null }>;
  value: string | null;
  onChange: (code: string | null) => void;
  label: string;
  className?: string;
}) {
  const current = chips.findIndex((c) => c.code === value);
  return (
    <div
      role="radiogroup"
      aria-label={label}
      onKeyDown={(e) => rovingRadioKeyDown(e, chips.length, current, (i) => onChange(chips[i].code))}
      className={cn("flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]", className)}
    >
      {chips.map((chip, i) => {
        const on = value === chip.code;
        return (
          <button
            key={chip.code ?? "all"}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={rovingTabIndex(i, current)}
            onClick={() => onChange(chip.code)}
            className={cn(
              "flex h-8 shrink-0 items-center gap-1.5 rounded-md border px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              on ? "border-primary bg-primary text-primary-foreground" : "border-border text-foreground hover:bg-muted",
            )}
          >
            {chip.accent && <span aria-hidden className="size-2 rounded-full" style={{ backgroundColor: chip.accent }} />}
            {chip.label}
          </button>
        );
      })}
    </div>
  );
}

type Slot = "WALL" | "FLOOR" | "CEILING" | "HANDRAIL" | "MIRROR";

/** The model's option in a slot's group, when the catalog knows it. */
function slotOption(catalog: CabinCatalog | null, model: CabinModel, slot: Slot) {
  const group = groupForSlot(catalog, slot);
  if (!group) return null;
  const ids = new Set((model.modelOptions ?? []).map((o) => o.optionId));
  return group.options.find((o) => ids.has(o.id)) ?? null;
}

/** The colour of the model's option in a slot's group, when the catalog knows it. */
function slotColor(catalog: CabinCatalog | null, model: CabinModel, slot: Slot) {
  const option = slotOption(catalog, model, slot);
  return option ? appearanceOf(option).color : null;
}

function ModelCard({
  model,
  styles,
  onUse,
}: {
  model: CabinModel;
  styles: CabinStyle[];
  onUse: ReferenceGridProps["onUse"];
}) {
  const t = useStudioText();
  const nameOf = useLocalizedName();
  const pro = useStudioUiStore((s) => s.mode === "pro");
  const catalog = useCabinDesignStore((s) => s.catalog);
  const inUse = useCabinDesignStore((s) => s.modelId === model.id);
  const style = styles.find((s) => s.code === model.styleCode);

  const wall = slotColor(catalog, model, "WALL");
  const floor = slotColor(catalog, model, "FLOOR");
  const ceiling = slotColor(catalog, model, "CEILING");

  const persons =
    model.personCount ??
    personsForLoad(model.ratedLoadKg ?? model.capacityKg ?? recommendedLoadForArea((model.widthMm * model.depthMm) / 1e6));

  const apply = (finishesOnly: boolean) => onUse(model, finishesOnly);

  return (
    <li
      className={cn(
        "overflow-hidden rounded-lg border bg-card transition-colors",
        inUse ? "border-primary ring-1 ring-primary" : "border-border hover:border-border-strong",
      )}
    >
      <div
        // Phones: a wider, shorter preview so two cards show in the sheet at once.
        className="relative aspect-[16/10] overflow-hidden bg-muted max-lg:aspect-[2/1]"
        style={wall && !model.heroImage ? { backgroundColor: `color-mix(in srgb, ${wall} 38%, hsl(var(--card)))` } : undefined}
      >
        {model.heroImage ? (
          <img src={model.heroImage} alt="" loading="lazy" className="size-full object-cover" />
        ) : catalog ? (
          // A realistic render replaces the illustration once ready (components/studio/immersive).
          <RealisticThumb model={model} catalog={catalog}>
            <CabinIllustration
              widthMm={model.widthMm}
              depthMm={model.depthMm}
              heightMm={model.heightMm}
              wall={slotOption(catalog, model, "WALL")}
              floor={slotOption(catalog, model, "FLOOR")}
              ceiling={slotOption(catalog, model, "CEILING")}
              handrail={slotOption(catalog, model, "HANDRAIL")}
              mirror={slotOption(catalog, model, "MIRROR")}
              className="size-full"
            />
          </RealisticThumb>
        ) : (
          <ModelThumb model={model} />
        )}
        <div className="absolute inset-x-2 top-2 flex items-start justify-between gap-2">
          {model.isFeatured ? (
            <Badge variant="electric" className="bg-card/90 backdrop-blur">
              <Star aria-hidden />
              {t("refs.featured")}
            </Badge>
          ) : (
            <span />
          )}
          {inUse && (
            <Badge variant="primary">
              <Check aria-hidden />
              {t("refs.inUse")}
            </Badge>
          )}
        </div>
        {(wall || floor || ceiling) && (
          <div className="absolute bottom-2 end-2 flex -space-x-1.5 rtl:space-x-reverse" aria-hidden>
            {[ceiling, wall, floor].filter(Boolean).map((c, i) => (
              <span key={i} className="size-4 rounded-full border-2 border-card shadow-xs" style={{ backgroundColor: c! }} />
            ))}
          </div>
        )}
      </div>

      <div className="space-y-2.5 p-3">
        <div className="flex items-start justify-between gap-2">
          <h4 className="text-sm font-semibold leading-snug text-foreground">{nameOf(model)}</h4>
          {style && (
            <Badge variant="outline" className="shrink-0 font-medium">
              <span aria-hidden className="size-1.5 rounded-full" style={{ backgroundColor: style.accent }} />
              {nameOf(style)}
            </Badge>
          )}
        </div>
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Users className="size-3.5" aria-hidden />
          {fill(t("refs.persons"), { n: persons })}
          <span aria-hidden>·</span>
          <span className="tabular-nums">
            <bdi dir="ltr">
              {model.widthMm} × {model.depthMm}
            </bdi>{" "}
            {t("unit.mm")}
          </span>
        </p>
        <div className={cn("grid gap-1.5", pro && "grid-cols-2")}>
          <Button type="button" size="sm" className="h-8 text-xs max-lg:h-11 max-lg:text-sm" onClick={() => apply(false)}>
            {t("refs.use")}
          </Button>
          {pro && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 text-xs max-lg:h-11 max-lg:text-sm"
              title={t("refs.finishesOnlyHint")}
              onClick={() => apply(true)}
            >
              {t("refs.finishesOnly")}
            </Button>
          )}
        </div>
      </div>
    </li>
  );
}

/** A mini plan of the model — walls and doors only, no dimensions. */
function ModelThumb({ model }: { model: CabinModel }) {
  const sheet = useMemo(() => {
    const full = planSheet({
      elevatorType: model.elevatorType ?? "PASSENGER",
      dimensions: { widthMm: model.widthMm, depthMm: model.depthMm, heightMm: model.heightMm },
      doors: (model.defaultDoorPlacements ?? []).map((d, i) => ({ ...d, id: `${model.id}-door-${i}` })),
      cop: null,
      copWidthMm: COP_WIDTH_MM,
    });
    return { ...full, prims: full.prims.filter((p) => p.layer === "CABIN" || p.layer === "DOORS") };
  }, [model]);
  return (
    <div className="flex size-full items-center justify-center p-5">
      <CabinDrawing sheet={sheet} className="pointer-events-none h-full max-w-full text-foreground" />
    </div>
  );
}

function ReferenceSkeleton({ gridClassName }: { gridClassName: string }) {
  return (
    <div aria-busy="true" className="space-y-3">
      <div className="flex gap-1.5">
        {[48, 64, 56, 60].map((w, i) => (
          <span key={i} className="h-8 animate-pulse rounded-full bg-muted" style={{ width: w }} />
        ))}
      </div>
      <div className={cn("grid gap-3", gridClassName)}>
        {[0, 1, 2].map((i) => (
          <div key={i} className={cn("overflow-hidden rounded-lg border border-border", i === 2 && "max-lg:hidden")}>
            <div className="aspect-[16/10] animate-pulse bg-muted max-lg:aspect-[2/1]" />
            <div className="space-y-2 p-3">
              <span className="block h-4 w-2/3 animate-pulse rounded bg-muted" />
              <span className="block h-3 w-1/2 animate-pulse rounded bg-muted" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
