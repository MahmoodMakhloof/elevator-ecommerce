"use client";

import { type CSSProperties } from "react";
import { Copy, DoorOpen, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { WALLS, type WallId } from "@/lib/cabin/geometry";
import {
  glassBlocker,
  SPLIT_DEFAULT_MM,
  SPLIT_MARGIN_MM,
  wallTreatment,
  type CabinLayout,
} from "@/lib/cabin/layout";
import { groupForSlot, pickBySlot } from "@/lib/cabin/slots";
import { useStudioText, type StudioKey } from "@/lib/cabin/studio-i18n";
import type { CabinOption, CabinOptionGroup } from "@/lib/cabin/types";
import { useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import { useStudioUiStore } from "@/lib/store/studioUi.store";
import { cn } from "@/lib/utils";
import { MaterialBrowser } from "./MaterialBrowser";
import { swatchBackground } from "./OptionSwatchGrid";
import {
  IssueRow,
  PanelNote,
  PanelSection,
  ToggleRow,
  ValueSlider,
  rovingRadioKeyDown,
  rovingTabIndex,
  undoToast,
  useLocalizedName,
} from "./shared";
import { SwatchSkeleton } from "./SwatchSkeleton";
import { CornersSection, WallProSections } from "./WallProSection";

/** What a glass wall looks like as a chip. */
const GLASS_CHIP: CSSProperties = {
  backgroundColor: "#d7eef2",
  backgroundImage: "linear-gradient(120deg, rgba(255,255,255,0.85), rgba(255,255,255,0) 45%, rgba(255,255,255,0.4) 70%, rgba(255,255,255,0) 90%)",
};

/**
 * The Walls tool. "All walls" sets the main finish (the priced wall option);
 * picking one wall — in the small plan here or by tapping it on the cabin —
 * gives that wall its own finish, two tones (a lower band and an upper band)
 * or, in Pro, panoramic glass.
 */
export function WallsPanel() {
  const t = useStudioText();
  const nameOf = useLocalizedName();
  const pro = useStudioUiStore((s) => s.mode === "pro");
  const wall = useStudioUiStore((s) => s.selectedWall);
  const catalog = useCabinDesignStore((s) => s.catalog);
  const loading = useCabinDesignStore((s) => s.catalogLoading);

  if (!catalog) return loading ? <SwatchSkeleton /> : <PanelNote>{t("swatch.loading")}</PanelNote>;
  const group = groupForSlot(catalog, "WALL");
  if (!group) return <PanelNote>{t("swatch.empty")}</PanelNote>;

  return (
    <div className="space-y-6">
      <WallSelector group={group} />
      {wall ? (
        <WallEditor key={wall} wall={wall} group={group} pro={pro} />
      ) : (
        <PanelSection
          title={nameOf(group)}
          aside={!group.isRequired && <span className="text-[11px] text-muted-foreground">{t("swatch.optional")}</span>}
        >
          <p className="text-[11px] leading-relaxed text-muted-foreground">{t("walls.allHint")}</p>
          <MaterialBrowser group={group} variant={pro ? "compact" : "large"} detail={pro} />
        </PanelSection>
      )}
      {/* v2: the corners' trim (all walls) */}
      {!wall && pro && <CornersSection />}
    </div>
  );
}

/** A wall's look as a small chip: its finish, two bands, or glass. */
function WallChip({ layout, wall, main, group, className }: {
  layout: CabinLayout;
  wall: WallId;
  main: CabinOption | undefined;
  group: CabinOptionGroup;
  className?: string;
}) {
  const tr = wallTreatment(layout, wall);
  const byId = (id: string | null) => (id ? group.options.find((o) => o.id === id) : undefined) ?? main;
  const face = (o: CabinOption | undefined): CSSProperties => (o ? swatchBackground(o) : { backgroundColor: "hsl(var(--muted))" });
  if (tr.glass) return <span aria-hidden className={cn("block rounded-[3px] border border-border-strong/60", className)} style={GLASS_CHIP} />;
  return (
    <span aria-hidden className={cn("flex flex-col overflow-hidden rounded-[3px] border border-border-strong/60", className)}>
      <span className="block flex-1" style={face(byId(tr.optionId))} />
      {tr.split && <span className="block h-px bg-foreground/40" />}
      {tr.split && <span className="block flex-1" style={face(byId(tr.split.lowerOptionId))} />}
    </span>
  );
}

/**
 * The four walls drawn as a plan (back at the top, the door side at the
 * bottom, always left-to-right like the drawings) around an "All walls"
 * button. A radio group: arrow keys move between the five choices.
 */
function WallSelector({ group }: { group: CabinOptionGroup }) {
  const t = useStudioText();
  const wall = useStudioUiStore((s) => s.selectedWall);
  const setWall = useStudioUiStore((s) => s.setSelectedWall);
  useCabinDesignStore((s) => s.layout);
  useCabinDesignStore((s) => s.layoutPlaced);
  const doors = useCabinDesignStore((s) => s.doors);
  const catalog = useCabinDesignStore((s) => s.catalog);
  const selections = useCabinDesignStore((s) => s.selections);
  const layout = useCabinDesignStore.getState().effectiveLayout();
  const main = pickBySlot(catalog, selections, "WALL");

  // DOM (and arrow-key) order: back, left, all, right, front.
  const order: Array<WallId | null> = ["BACK", "LEFT", null, "RIGHT", "FRONT"];
  const current = order.indexOf(wall);
  const area: Record<string, string> = {
    BACK: "col-start-2 row-start-1",
    LEFT: "col-start-1 row-start-2",
    RIGHT: "col-start-3 row-start-2",
    FRONT: "col-start-2 row-start-3",
    ALL: "col-start-2 row-start-2",
  };

  return (
    <div className="space-y-1.5">
      <span className="text-xs font-medium text-muted-foreground">{t("walls.selector")}</span>
      <div
        role="radiogroup"
        aria-label={t("walls.selector")}
        dir="ltr"
        onKeyDown={(e) => rovingRadioKeyDown(e, order.length, current, (i) => setWall(order[i]))}
        className="mx-auto grid h-44 w-full max-w-[300px] grid-cols-[72px_minmax(0,1fr)_72px] grid-rows-[48px_minmax(0,1fr)_48px] gap-1.5"
      >
        {order.map((w, i) => {
          const on = w === wall;
          if (!w) {
            return (
              <button
                key="all"
                type="button"
                role="radio"
                aria-checked={on}
                tabIndex={rovingTabIndex(i, current)}
                onClick={() => setWall(null)}
                className={cn(
                  area.ALL,
                  "flex items-center justify-center rounded-md border border-dashed px-2 text-center text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  on ? "border-primary bg-accent text-primary" : "border-border-strong text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                {t("walls.all")}
              </button>
            );
          }
          const tr = wallTreatment(layout, w);
          const own = !!(tr.optionId || tr.split || tr.glass || tr.panels || tr.rail);
          const door = doors.some((d) => d.wall === w);
          const vertical = w === "LEFT" || w === "RIGHT";
          return (
            <button
              key={w}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={`${t(`walls.name.${w}` as StudioKey)}${own ? ` · ${t("walls.own")}` : ""}${door ? ` · ${t("walls.hasDoor")}` : ""}`}
              tabIndex={rovingTabIndex(i, current)}
              onClick={() => setWall(w)}
              className={cn(
                area[w],
                "flex min-w-0 gap-1.5 rounded-md border p-1.5 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                vertical ? "flex-col items-stretch" : "items-center",
                on ? "border-primary bg-accent text-foreground ring-1 ring-primary" : "border-border bg-card text-muted-foreground hover:border-border-strong hover:text-foreground",
              )}
            >
              <WallChip
                layout={layout}
                wall={w}
                main={main}
                group={group}
                className={vertical ? "min-h-6 w-full flex-1" : "h-full w-9 shrink-0"}
              />
              <span className={cn("flex min-w-0 items-center gap-1", vertical && "justify-center")}>
                <span className="truncate">{t(`wall.${w}`)}</span>
                {door && <DoorOpen aria-hidden className="size-3 shrink-0 opacity-70" />}
                {own && <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-electric" />}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** One wall's own controls: finish, two tones, glass, and copying it to the rest. */
function WallEditor({ wall, group, pro }: { wall: WallId; group: CabinOptionGroup; pro: boolean }) {
  const t = useStudioText();
  useCabinDesignStore((s) => s.layout);
  useCabinDesignStore((s) => s.layoutPlaced);
  useCabinDesignStore((s) => s.doors);
  useCabinDesignStore((s) => s.cop);
  const dims = useCabinDesignStore((s) => s.dimensions);
  const catalog = useCabinDesignStore((s) => s.catalog);
  const selections = useCabinDesignStore((s) => s.selections);
  const store = useCabinDesignStore.getState();
  const layout = store.effectiveLayout();
  const tr = wallTreatment(layout, wall);
  const main = pickBySlot(catalog, selections, "WALL");
  const blocker = glassBlocker(wall, store.layoutContext());
  const issues = store.layoutIssues().filter((i) => i.wall === wall);
  const plain = !tr.optionId && !tr.split && !tr.glass && !tr.panels && !tr.rail;
  const maxSplit = dims.heightMm - SPLIT_MARGIN_MM;

  const moveSplit = (heightMm: number) => {
    const current = wallTreatment(useCabinDesignStore.getState().effectiveLayout(), wall);
    if (!current.split) return;
    const walls = { ...(useCabinDesignStore.getState().effectiveLayout().walls ?? {}) };
    walls[wall] = { ...current, split: { ...current.split, heightMm } };
    store.setLayout({ walls }, { checkpoint: false });
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-foreground">{t(`walls.name.${wall}` as StudioKey)}</h3>
        {!plain && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-7 px-2 text-xs"
            onClick={() => {
              const walls = { ...(layout.walls ?? {}) };
              delete walls[wall];
              store.setLayout({ walls });
            }}
          >
            <RotateCcw aria-hidden className="size-3.5" />
            {t("walls.reset")}
          </Button>
        )}
      </div>

      {issues.length > 0 && (
        <div aria-live="polite" className="space-y-2">
          {issues.map((issue, i) => (
            <IssueRow key={`${issue.code}-${i}`} issue={issue} />
          ))}
        </div>
      )}

      {tr.glass ? (
        <PanelNote>{t("walls.glassOn")}</PanelNote>
      ) : (
        <>
          <PanelSection title={tr.split ? t("walls.upperFinish") : t("walls.finish")}>
            <MaterialBrowser
              group={group}
              label={tr.split ? t("walls.upperFinish") : t("walls.finish")}
              variant={pro ? "compact" : "large"}
              detail={pro}
              value={tr.optionId}
              onChoose={(id) => store.setWallFinish(wall, id)}
              noneLabel={t("walls.sameAsMain")}
              noneOption={main}
            />
          </PanelSection>

          <section className="space-y-3 rounded-lg border border-border p-3">
            <ToggleRow
              label={t("walls.twoTone")}
              hint={t("walls.twoToneHint")}
              checked={!!tr.split}
              disabled={maxSplit < SPLIT_MARGIN_MM}
              onChange={(on) =>
                store.setWallSplit(wall, on ? { heightMm: Math.min(SPLIT_DEFAULT_MM, maxSplit), lowerOptionId: null } : null)
              }
            />
            {tr.split && (
              <>
                <div className="space-y-1.5">
                  <span className="text-xs font-medium text-muted-foreground">{t("walls.splitHeight")}</span>
                  <ValueSlider
                    label={t("walls.splitHeight")}
                    value={tr.split.heightMm}
                    min={SPLIT_MARGIN_MM}
                    max={maxSplit}
                    unit={t("unit.mm")}
                    onMove={moveSplit}
                  />
                </div>
                <div className="space-y-1.5">
                  <span className="text-xs font-medium text-muted-foreground">{t("walls.lowerFinish")}</span>
                  <MaterialBrowser
                    group={group}
                    label={t("walls.lowerFinish")}
                    variant="compact"
                    detail={false}
                    value={tr.split.lowerOptionId}
                    onChoose={(id) => store.setWallSplit(wall, { heightMm: tr.split!.heightMm, lowerOptionId: id })}
                    noneLabel={t("walls.sameAsMain")}
                    noneOption={main}
                  />
                </div>
              </>
            )}
          </section>
        </>
      )}

      {/* v2: panels & joints, mid-rail */}
      {pro && <WallProSections wall={wall} />}

      {pro && (
        <section className="rounded-lg border border-border p-3">
          <ToggleRow
            label={t("walls.glass")}
            hint={t("walls.glassHint")}
            checked={tr.glass}
            // A wall already glass can always be switched back.
            disabled={!tr.glass && !!blocker}
            reason={!tr.glass && blocker ? t(blocker === "door" ? "walls.glassDoor" : "walls.glassCop") : undefined}
            onChange={(on) => store.setWallGlass(wall, on)}
          />
        </section>
      )}

      <Button
        type="button"
        variant="outline"
        className="h-9 w-full text-xs"
        // A glass wall has no finish to copy; a plain wall copies the main finish back onto the rest.
        disabled={tr.glass || (plain && !WALLS.some((w) => w !== wall && !!layout.walls?.[w]))}
        onClick={() => {
          store.applyWallToAll(wall);
          undoToast(t("walls.applied"), t("action.undo"));
        }}
      >
        <Copy aria-hidden className="size-3.5" />
        {t("walls.applyAll")}
      </Button>
    </div>
  );
}
