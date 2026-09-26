"use client";

import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import { Plus, Trash2, DoorOpen, Ruler, Layers, X, Grid3x3, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { InfoTip } from "@/components/ui/info-tip";
import { StepHint } from "@/components/ui/step-hint";
import { useI18n } from "@/lib/i18n";
import { cn, formatCurrency } from "@/lib/utils";
import {
  useCabinDesignStore,
  DIMENSION_LIMITS,
  DEFAULT_DOOR_WIDTH,
} from "@/lib/store/cabinDesign.store";
import {
  copFitsOn,
  copRange,
  COP_WIDTH_MM,
  defaultCopPlacement,
  doorRange,
  findDoorSlot,
  MIN_DOOR_WIDTH_MM,
  WALLS,
  wallLengthMm,
} from "@/lib/cabin/geometry";
import { swatchColor } from "@/lib/cabin/swatch";
import { CabinPlanView } from "./CabinPlanView";
import { CabinElevationView } from "./CabinElevationView";
import { MaterialPalette } from "./MaterialPalette";

const Cabin3DView = dynamic(() => import("./Cabin3DView"), {
  ssr: false,
  loading: () => (
    <div
      className="h-[420px] animate-pulse rounded-2xl bg-muted"
      aria-busy="true"
    />
  ),
});

const WALL_LABELS: Record<string, [string, string]> = {
  FRONT: ["أمامي", "Front"],
  BACK: ["خلفي", "Back"],
  LEFT: ["يسار", "Left"],
  RIGHT: ["يمين", "Right"],
};

const DimField = ({
  label,
  value,
  onChange,
  min,
  max,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
}) => (
  <label className="flex-1">
    <span className="mb-1 block text-xs font-medium text-muted-foreground">
      {label}
    </span>
    <Input
      type="number"
      dir="ltr"
      key={value}
      defaultValue={value}
      min={min}
      max={max}
      step={10}
      onBlur={(e) => {
        const next = e.target.value === "" ? value : Number(e.target.value);
        onChange(next);
        e.target.value = String(
          Math.min(max ?? Infinity, Math.max(min ?? 0, next)),
        );
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
      className="h-10 px-3"
    />
  </label>
);

export function CabinConfigurator({ onContinue }: { onContinue: () => void }) {
  const { t, locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  const catalog = useCabinDesignStore((s) => s.catalog);
  const dimensions = useCabinDesignStore((s) => s.dimensions);
  const doors = useCabinDesignStore((s) => s.doors);
  const selections = useCabinDesignStore((s) => s.selections);
  const selectedDoorId = useCabinDesignStore((s) => s.selectedDoorId);
  const setDimensions = useCabinDesignStore((s) => s.setDimensions);
  const addDoorAt = useCabinDesignStore((s) => s.addDoorAt);
  const addDoor = useCabinDesignStore((s) => s.addDoor);
  const moveDoor = useCabinDesignStore((s) => s.moveDoor);
  const setDoorWall = useCabinDesignStore((s) => s.setDoorWall);
  const setDoorWidth = useCabinDesignStore((s) => s.setDoorWidth);
  const removeDoor = useCabinDesignStore((s) => s.removeDoor);
  const selectDoor = useCabinDesignStore((s) => s.selectDoor);
  const cop = useCabinDesignStore((s) => s.cop);
  const setCopWall = useCabinDesignStore((s) => s.setCopWall);
  const moveCop = useCabinDesignStore((s) => s.moveCop);
  const resetCop = useCabinDesignStore((s) => s.resetCop);

  const [addMode, setAddMode] = useState(false);
  const [view, setView] = useState<"3d" | "plan" | "front">("3d");

  const quote = useCabinDesignStore((s) => s.quote);
  const quoteLoading = useCabinDesignStore((s) => s.quoteLoading);
  const quoteError = useCabinDesignStore((s) => s.quoteError);
  const validation = useCabinDesignStore((s) => s.validate)();

  /**
   * The preview paints the four surfaces it knows how to draw. It finds them by
   * the canonical group codes, so a catalog with extra groups still renders —
   * those groups simply do not change the drawing.
   */
  const colors = useMemo(() => {
    const optionIn = (groupCode: string) => {
      const group = catalog?.groups.find((g) => g.code === groupCode);
      if (!group) return undefined;
      const id = selections[group.id]?.[0];
      return group.options.find((o) => o.id === id);
    };
    return {
      wall: swatchColor(optionIn("WALL_MATERIAL")),
      ceiling: swatchColor(optionIn("CEILING_DESIGN")),
      floor: swatchColor(optionIn("FLOOR_MARBLE")),
      door: swatchColor(optionIn("DOOR_STYLE")),
    };
  }, [catalog, selections]);

  const limits = DIMENSION_LIMITS;
  const copColumn = /COLUMN/.test(
    (() => {
      const group = catalog?.groups.find((g) => g.code === "CONTROL_PANEL");
      return group?.options.find((o) => selections[group.id]?.includes(o.id))?.code ?? "";
    })(),
  );

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      {/* Left: live preview */}
      <div className="min-w-0 space-y-4">
        {/* view toggle (mobile-friendly) */}
        <div className="flex items-center justify-between">
          <div className="inline-flex rounded-lg border border-border p-1">
            <button
              type="button"
              onClick={() => setView("3d")}
              aria-pressed={view === "3d"}
              className={cn(
                "rounded-md px-3 py-1.5 text-sm font-medium",
                view === "3d" && "bg-primary text-primary-foreground",
              )}
            >
              3D
            </button>
            <button
              type="button"
              onClick={() => setView("plan")}
              className={cn(
                "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                view === "plan"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {L("مسقط أفقي", "Top view")}
            </button>
            <button
              type="button"
              onClick={() => setView("front")}
              className={cn(
                "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                view === "front"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {L("واجهة أمامية", "Front view")}
            </button>
          </div>
          <Button
            type="button"
            variant={addMode ? "default" : "outline"}
            size="sm"
            aria-pressed={addMode}
            onClick={() => {
              // The front view cannot show side walls, so place doors in 3D.
              if (view === "front") setView("3d");
              setAddMode((v) => !v);
            }}
          >
            {addMode ? <X className="size-4" /> : <Plus className="size-4" />}
            {addMode
              ? L("إلغاء الإضافة", "Cancel adding")
              : L("إضافة باب", "Add door")}
          </Button>
        </div>

        {view === "3d" ? (
          <Cabin3DView
            addMode={addMode}
            onPlaceDoor={(wall, offset) => {
              addDoorAt(wall, offset);
              setAddMode(false);
            }}
          />
        ) : (
          <Card>
            <CardContent className="p-4">
              <div className={cn("grid gap-4", "grid-cols-1")}>
                <div className={cn(view === "plan" ? "block" : "hidden")}>
                  <p className="mb-1 text-center text-xs font-medium text-muted-foreground">
                    {L("مسقط أفقي", "Top view")}
                  </p>
                  <CabinPlanView
                    dimensions={dimensions}
                    doors={doors}
                    cop={cop}
                    wallColor={colors.wall}
                    addMode={addMode}
                    selectedDoorId={selectedDoorId}
                    onPlaceDoor={(wall, offset) => {
                      // The tap marks the middle of the new door.
                      if (addDoorAt(wall, offset - DEFAULT_DOOR_WIDTH / 2))
                        setAddMode(false);
                    }}
                    onMoveDoor={moveDoor}
                    onSelectDoor={selectDoor}
                  />
                </div>
                <div className={cn(view === "front" ? "block" : "hidden")}>
                  <p className="mb-1 text-center text-xs font-medium text-muted-foreground">
                    {L("واجهة أمامية", "Front view")}
                  </p>
                  <CabinElevationView
                    dimensions={dimensions}
                    doors={doors}
                    wallColor={colors.wall}
                    ceilingColor={colors.ceiling}
                    floorColor={colors.floor}
                    doorColor={colors.door}
                    cop={cop}
                    copColumn={copColumn}
                  />
                </div>
              </div>
              {addMode && view === "plan" && (
                <p className="mt-2 text-center text-xs text-info">
                  {L(
                    "انقر على أحد الجدران لإضافة باب",
                    "Click on a wall to place a door",
                  )}
                </p>
              )}
            </CardContent>
          </Card>
        )}

        {/* doors — the part customers change most, so it is always open */}
        <Card>
          <CardContent className="space-y-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <DoorOpen className="size-4 text-primary" />
                {L("الأبواب", "Doors")}
                <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                  {doors.length}
                </span>
              </div>
              <div
                className="flex flex-wrap gap-1.5"
                aria-label={L("إضافة باب على جدار", "Add a door on a wall")}
              >
                {WALLS.map((wall) => {
                  const room = !!findDoorSlot(
                    wall,
                    wallLengthMm(wall, dimensions) / 2,
                    DEFAULT_DOOR_WIDTH,
                    doors,
                    dimensions,
                  );
                  return (
                    <Button
                      key={wall}
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-8 px-2.5 text-xs"
                      disabled={!room}
                      title={
                        room
                          ? undefined
                          : L("لا توجد مساحة لباب آخر", "No room for another door")
                      }
                      onClick={() => addDoor(wall)}
                    >
                      <Plus className="size-3.5" />
                      {L(WALL_LABELS[wall][0], WALL_LABELS[wall][1])}
                    </Button>
                  );
                })}
              </div>
            </div>
            {doors.length === 0 && (
              <p className="rounded-lg border border-dashed border-destructive/40 p-3 text-xs text-destructive">
                {L("أضف بابًا واحدًا على الأقل.", "Add at least one door.")}
              </p>
            )}
            <ul className="space-y-2">
              {doors.map((d, i) => {
                const [start, end] = doorRange(d, doors, dimensions);
                const selected = d.id === selectedDoorId;
                return (
                  <li
                    key={d.id}
                    className={cn(
                      "space-y-2 rounded-lg border p-2.5 transition-colors",
                      selected
                        ? "border-primary/50 bg-primary/5"
                        : "border-border hover:border-primary/30",
                    )}
                    onClick={() => selectDoor(d.id)}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-foreground">
                        {L("باب", "Door")} {i + 1}
                      </span>
                      <div
                        className="inline-flex rounded-md border border-border p-0.5"
                        role="radiogroup"
                        aria-label={L("الجدار", "Wall")}
                      >
                        {WALLS.map((wall) => {
                          const on = d.wall === wall;
                          const fits =
                            on ||
                            !!findDoorSlot(
                              wall,
                              wallLengthMm(wall, dimensions) / 2,
                              d.widthMm,
                              doors,
                              dimensions,
                              d.id,
                            );
                          return (
                            <button
                              key={wall}
                              type="button"
                              role="radio"
                              aria-checked={on}
                              disabled={!fits}
                              onClick={(e) => {
                                e.stopPropagation();
                                setDoorWall(d.id, wall);
                              }}
                              className={cn(
                                "rounded px-2 py-1 text-[11px] font-medium transition-colors disabled:opacity-40",
                                on
                                  ? "bg-primary text-primary-foreground"
                                  : "text-muted-foreground hover:text-foreground",
                              )}
                            >
                              {L(WALL_LABELS[wall][0], WALL_LABELS[wall][1])}
                            </button>
                          );
                        })}
                      </div>
                      <label
                        className="ms-auto flex items-center gap-1 text-xs text-muted-foreground"
                        dir="ltr"
                      >
                        <span>{L("عرض", "W")}</span>
                        <Input
                          type="number"
                          key={d.widthMm}
                          defaultValue={d.widthMm}
                          min={MIN_DOOR_WIDTH_MM}
                          max={end - start}
                          step={10}
                          onClick={(e) => e.stopPropagation()}
                          onBlur={(e) => {
                            const width =
                              e.target.value === ""
                                ? d.widthMm
                                : Number(e.target.value);
                            setDoorWidth(d.id, width);
                            e.target.value = String(
                              useCabinDesignStore
                                .getState()
                                .doors.find((x) => x.id === d.id)?.widthMm ??
                                width,
                            );
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") e.currentTarget.blur();
                          }}
                          className="h-8 w-20 px-2 text-xs"
                        />
                        <span>{L("مم", "mm")}</span>
                      </label>
                      <button
                        type="button"
                        disabled={doors.length === 1}
                        title={
                          doors.length === 1
                            ? L(
                                "الكابينة تحتاج بابًا واحدًا على الأقل",
                                "A cabin needs at least one door",
                              )
                            : undefined
                        }
                        onClick={(e) => {
                          e.stopPropagation();
                          removeDoor(d.id);
                        }}
                        className="rounded-md p-1.5 text-destructive hover:bg-destructive-soft disabled:pointer-events-none disabled:opacity-30"
                        aria-label={L("حذف الباب", "Remove door")}
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                    {end - start > d.widthMm && (
                      <label className="flex items-center gap-2 text-[11px] text-muted-foreground">
                        <span className="shrink-0">{L("المكان", "Position")}</span>
                        <input
                          type="range"
                          dir="ltr"
                          min={start}
                          max={end - d.widthMm}
                          step={10}
                          value={d.offsetMm}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => moveDoor(d.id, Number(e.target.value))}
                          className="h-1.5 w-full cursor-pointer accent-primary"
                          aria-label={L("مكان الباب على الجدار", "Door position on the wall")}
                        />
                        <span className="w-14 shrink-0 text-end tabular-nums" dir="ltr">
                          {d.offsetMm} mm
                        </span>
                      </label>
                    )}
                  </li>
                );
              })}
            </ul>
          </CardContent>
        </Card>

        <ControlPanelCard
          cop={cop}
          copRangeMm={cop ? copRange(cop, doors, dimensions) : null}
          wallFits={(wall) => copFitsOn(wall, doors, dimensions)}
          atDefault={
            !!cop &&
            JSON.stringify(cop) === JSON.stringify(defaultCopPlacement(doors, dimensions))
          }
          typeName={(() => {
            const group = catalog?.groups.find((g) => g.code === "CONTROL_PANEL");
            const option = group?.options.find((o) => selections[group.id]?.includes(o.id));
            return option ? L(option.nameAr || option.name, option.name) : null;
          })()}
          onWall={setCopWall}
          onMove={moveCop}
          onReset={resetCop}
        />

        <div
          className="flex flex-wrap gap-2"
          aria-label={L("مقاسات سريعة", "Quick sizes")}
        >
          {[
            ["مدمجة", "Compact", 1000, 1300, 2200],
            ["كلاسيك", "Classic", 1100, 1400, 2300],
            ["واسعة", "Spacious", 1200, 1500, 2400],
          ].map(([ar, en, width, depth, height]) => (
            <Button
              key={en}
              type="button"
              variant={
                dimensions.widthMm === width &&
                dimensions.depthMm === depth &&
                dimensions.heightMm === height
                  ? "default"
                  : "outline"
              }
              onClick={() =>
                setDimensions({
                  widthMm: Number(width),
                  depthMm: Number(depth),
                  heightMm: Number(height),
                })
              }
            >
              {L(String(ar), String(en))}{" "}
              <span className="text-xs opacity-70" dir="ltr">
                {width} × {depth}
              </span>
            </Button>
          ))}
        </div>
        <details className="space-y-4 rounded-xl border border-border p-4">
          <summary className="cursor-pointer text-sm font-semibold">
            {L("تخصيص الأبعاد", "Fine-tune dimensions")}
          </summary>
          {/* dimensions */}
          <Card>
            <CardContent className="space-y-3 p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <Ruler className="size-4 text-primary" />{" "}
                {L("الأبعاد (مم)", "Dimensions (mm)")}
                <InfoTip text={t.guidance.cabin.dimensionsTip} />
              </div>
              <div className="flex gap-3">
                <DimField
                  label={L("العرض", "Width")}
                  value={dimensions.widthMm}
                  onChange={(v) => setDimensions({ widthMm: v })}
                  min={limits?.minWidthMm}
                  max={limits?.maxWidthMm}
                />
                <DimField
                  label={L("العمق", "Depth")}
                  value={dimensions.depthMm}
                  onChange={(v) => setDimensions({ depthMm: v })}
                  min={limits?.minDepthMm}
                  max={limits?.maxDepthMm}
                />
                <DimField
                  label={L("الارتفاع", "Height")}
                  value={dimensions.heightMm}
                  onChange={(v) => setDimensions({ heightMm: v })}
                  min={limits?.minHeightMm}
                  max={limits?.maxHeightMm}
                />
              </div>
              {limits && (
                <p className="text-xs text-muted-foreground">
                  {L("النطاق", "Range")}: {L("العرض", "W")}{" "}
                  <span dir="ltr">
                    {limits.minWidthMm}–{limits.maxWidthMm}
                  </span>{" "}
                  · {L("العمق", "D")}{" "}
                  <span dir="ltr">
                    {limits.minDepthMm}–{limits.maxDepthMm}
                  </span>{" "}
                  · {L("الارتفاع", "H")}{" "}
                  <span dir="ltr">
                    {limits.minHeightMm}–{limits.maxHeightMm}
                  </span>{" "}
                  {L("مم", "mm")}
                </p>
              )}
            </CardContent>
          </Card>

        </details>
      </div>

      {/* Right: materials + price */}
      <div className="min-w-0 space-y-4 lg:sticky lg:top-24 lg:self-start">
        <Card>
          <CardContent className="p-4">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-foreground">
              <Layers className="size-4 text-primary" />{" "}
              {L("الخامات", "Materials")}
            </div>
            <StepHint className="mb-3">
              {t.guidance.cabin.materialsTip}
            </StepHint>
            <MaterialPalette />
          </CardContent>
        </Card>

        {/* Price. Comes from the server: it depends on what every eligible
            factory charges, which is not knowable in the browser. */}
        <Card className="border-primary/20">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">
                {L("السعر", "Your price")}
              </span>
              {quoteLoading && (
                <span className="text-[11px] text-muted-foreground">
                  {L("بنحسب…", "Pricing…")}
                </span>
              )}
            </div>

            {quoteError ? (
              <p className="mt-2 text-sm text-destructive">{quoteError}</p>
            ) : quote ? (
              <>
                <div className="mt-1 text-2xl font-bold tabular-nums text-foreground">
                  {formatCurrency(quote.total, locale, quote.currency)}
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {L(
                    `التسليم خلال ${quote.estimatedLeadTimeDays} يوم تقريبًا`,
                    `Ready in about ${quote.estimatedLeadTimeDays} days`,
                  )}
                </p>
                <dl className="mt-3 space-y-1 text-xs text-muted-foreground">
                  <div className="flex justify-between">
                    <dt>{L("الكابينة", "The cabin")}</dt>
                    <dd className="tabular-nums">
                      {formatCurrency(quote.baseAmount, locale, quote.currency)}
                    </dd>
                  </div>
                  {quote.lines.map((line) => (
                    <div
                      key={line.optionId}
                      className="flex justify-between gap-2"
                    >
                      <dt className="truncate">
                        {locale === "ar" && line.optionNameAr
                          ? line.optionNameAr
                          : line.optionName}
                      </dt>
                      <dd className="shrink-0 tabular-nums">
                        {formatCurrency(line.amount, locale, quote.currency)}
                      </dd>
                    </div>
                  ))}
                </dl>
              </>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">
                {L(
                  "اختار خاماتك وهتشوف السعر على طول.",
                  "Choose your finishes and the price appears here.",
                )}
              </p>
            )}

            <Button
              type="button"
              className="mt-4 w-full"
              size="lg"
              variant="electric"
              disabled={
                !validation.ok || !quote || quoteLoading || !!quoteError
              }
              onClick={onContinue}
            >
              {L("متابعة للمراجعة", "Continue to review")}
            </Button>
            {!validation.ok && (
              <p className="mt-2 text-center text-xs text-muted-foreground">
                {L(
                  "كمّل اختياراتك وضيف باب.",
                  "Finish your choices and add a door.",
                )}
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

/**
 * Where the button panel goes. The factory supplies the panel and cuts its
 * opening from this, so the spot is always buildable — the store re-seats it
 * whenever a door or the cabin size changes. Its type is picked with the other
 * finishes (the CONTROL_PANEL group in the palette).
 */
function ControlPanelCard({
  cop,
  copRangeMm,
  wallFits,
  atDefault,
  typeName,
  onWall,
  onMove,
  onReset,
}: {
  cop: { wall: string; offsetMm: number } | null;
  copRangeMm: [number, number] | null;
  wallFits: (wall: (typeof WALLS)[number]) => boolean;
  atDefault: boolean;
  typeName: string | null;
  onWall: (wall: (typeof WALLS)[number]) => boolean;
  onMove: (offsetMm: number) => void;
  onReset: () => void;
}) {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  return (
    <Card>
      <CardContent className="space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Grid3x3 className="size-4 text-primary" />
            {L("لوحة التحكم", "Control panel")}
          </div>
          {cop && !atDefault && (
            <Button type="button" size="sm" variant="ghost" className="h-8 px-2.5 text-xs" onClick={onReset}>
              <Undo2 className="size-3.5" />
              {L("رجّعها جنب الباب", "Back beside the door")}
            </Button>
          )}
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          {typeName
            ? L(`النوع: ${typeName}. غيّره من الخامات.`, `Type: ${typeName}. Change it under materials.`)
            : L("اختار نوع اللوحة من الخامات.", "Pick the panel type under materials.")}{" "}
          {L(
            "المصنع بيورّد اللوحة وبيفتح مكانها في الحيطة اللي تحددها هنا.",
            "The factory supplies the panel and cuts its opening where you set it here.",
          )}
        </p>

        {!cop ? (
          <p className="rounded-lg border border-dashed border-border p-3 text-xs text-muted-foreground">
            {L("ضيف باب الأول علشان نحدد مكان اللوحة.", "Add a door first to place the panel.")}
          </p>
        ) : (
          <div className="space-y-2 rounded-lg border border-primary/30 bg-primary/5 p-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-foreground">{L("الحيطة", "Wall")}</span>
              <div
                className="inline-flex rounded-md border border-border bg-card p-0.5"
                role="radiogroup"
                aria-label={L("حيطة لوحة التحكم", "Control panel wall")}
              >
                {WALLS.map((wall) => {
                  const on = cop.wall === wall;
                  const fits = on || wallFits(wall);
                  return (
                    <button
                      key={wall}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      disabled={!fits}
                      title={fits ? undefined : L("مفيش مكان للوحة على الحيطة دي", "No room for the panel on this wall")}
                      onClick={() => onWall(wall)}
                      className={cn(
                        "rounded px-2 py-1 text-[11px] font-medium transition-colors disabled:opacity-40",
                        on ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {L(WALL_LABELS[wall][0], WALL_LABELS[wall][1])}
                    </button>
                  );
                })}
              </div>
              <span className="ms-auto text-[11px] text-muted-foreground" dir="ltr">
                {COP_WIDTH_MM} mm
              </span>
            </div>
            {copRangeMm && copRangeMm[1] - copRangeMm[0] > COP_WIDTH_MM && (
              <label className="flex items-center gap-2 text-[11px] text-muted-foreground">
                <span className="shrink-0">{L("المكان", "Position")}</span>
                <input
                  type="range"
                  dir="ltr"
                  min={copRangeMm[0]}
                  max={copRangeMm[1] - COP_WIDTH_MM}
                  step={10}
                  value={cop.offsetMm}
                  onChange={(e) => onMove(Number(e.target.value))}
                  className="h-1.5 w-full cursor-pointer accent-primary"
                  aria-label={L("مكان اللوحة على الحيطة", "Panel position on the wall")}
                />
                <span className="w-14 shrink-0 text-end tabular-nums" dir="ltr">
                  {cop.offsetMm} mm
                </span>
              </label>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
