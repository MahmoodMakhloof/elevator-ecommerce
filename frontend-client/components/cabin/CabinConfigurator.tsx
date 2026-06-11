"use client";

import { useMemo, useState } from "react";
import { Plus, Trash2, DoorOpen, Ruler, Layers } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { InfoTip } from "@/components/ui/info-tip";
import { StepHint } from "@/components/ui/step-hint";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import { swatchColor } from "@/lib/cabin/swatch";
import { CabinPlanView } from "./CabinPlanView";
import { CabinElevationView } from "./CabinElevationView";
import { MaterialPalette } from "./MaterialPalette";

const WALL_LABELS: Record<string, [string, string]> = {
  FRONT: ["أمامي", "Front"],
  BACK: ["خلفي", "Back"],
  LEFT: ["يسار", "Left"],
  RIGHT: ["يمين", "Right"],
};

export function CabinConfigurator({ onContinue }: { onContinue: () => void }) {
  const { t, locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  const catalog = useCabinDesignStore((s) => s.catalog);
  const dimensions = useCabinDesignStore((s) => s.dimensions);
  const doors = useCabinDesignStore((s) => s.doors);
  const wallMaterialId = useCabinDesignStore((s) => s.wallMaterialId);
  const ceilingMaterialId = useCabinDesignStore((s) => s.ceilingMaterialId);
  const floorOptionId = useCabinDesignStore((s) => s.floorOptionId);
  const doorStyleId = useCabinDesignStore((s) => s.doorStyleId);
  const selectedDoorId = useCabinDesignStore((s) => s.selectedDoorId);
  const setDimensions = useCabinDesignStore((s) => s.setDimensions);
  const addDoorAt = useCabinDesignStore((s) => s.addDoorAt);
  const moveDoor = useCabinDesignStore((s) => s.moveDoor);
  const setDoorWidth = useCabinDesignStore((s) => s.setDoorWidth);
  const removeDoor = useCabinDesignStore((s) => s.removeDoor);
  const selectDoor = useCabinDesignStore((s) => s.selectDoor);

  const [addMode, setAddMode] = useState(false);
  const [view, setView] = useState<"plan" | "front">("plan");

  const price = useCabinDesignStore((s) => s.getClientPrice)();
  const validation = useCabinDesignStore((s) => s.validate)();

  const colors = useMemo(() => {
    const wall = catalog?.wallMaterials.find((m) => m.id === wallMaterialId);
    const ceiling = catalog?.ceilingMaterials.find((m) => m.id === ceilingMaterialId);
    const floor = catalog?.floorOptions.find((f) => f.id === floorOptionId);
    const door = catalog?.doorStyles.find((d) => d.id === doorStyleId);
    return {
      wall: swatchColor(wall),
      ceiling: swatchColor(ceiling),
      floor: swatchColor(floor),
      door: swatchColor(door),
    };
  }, [catalog, wallMaterialId, ceilingMaterialId, floorOptionId, doorStyleId]);

  const limits = catalog?.pricing;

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
      <span className="mb-1 block text-xs font-medium text-muted-foreground">{label}</span>
      <input
        type="number"
        dir="ltr"
        value={value}
        min={min}
        max={max}
        step={10}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-10 w-full rounded-md border border-border bg-card px-3 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
      />
    </label>
  );

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
      {/* Left: live preview */}
      <div className="space-y-4">
        {/* view toggle (mobile-friendly) */}
        <div className="flex items-center justify-between">
          <div className="inline-flex rounded-lg border border-border p-1">
            <button
              type="button"
              onClick={() => setView("plan")}
              className={cn(
                "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                view === "plan" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {L("مسقط أفقي", "Top view")}
            </button>
            <button
              type="button"
              onClick={() => setView("front")}
              className={cn(
                "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                view === "front" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {L("واجهة أمامية", "Front view")}
            </button>
          </div>
          <Button
            type="button"
            variant={addMode ? "default" : "outline"}
            size="sm"
            onClick={() => setAddMode((v) => !v)}
          >
            <Plus className="size-4" />
            {addMode ? L("انقر على جدار", "Click a wall") : L("إضافة باب", "Add door")}
          </Button>
        </div>

        <Card>
          <CardContent className="p-4">
            <div className={cn("grid gap-4", "lg:grid-cols-2")}>
              <div className={cn(view === "plan" ? "block" : "hidden", "lg:block")}>
                <p className="mb-1 text-center text-xs font-medium text-muted-foreground">
                  {L("مسقط أفقي", "Top view")}
                </p>
                <CabinPlanView
                  dimensions={dimensions}
                  doors={doors}
                  wallColor={colors.wall}
                  addMode={addMode}
                  selectedDoorId={selectedDoorId}
                  onPlaceDoor={(wall, offset) => {
                    addDoorAt(wall, offset);
                    setAddMode(false);
                  }}
                  onMoveDoor={moveDoor}
                  onSelectDoor={selectDoor}
                />
              </div>
              <div className={cn(view === "front" ? "block" : "hidden", "lg:block")}>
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
                />
              </div>
            </div>
            {addMode && (
              <p className="mt-2 text-center text-xs text-info">
                {L("انقر على أحد الجدران لإضافة باب", "Click on a wall to place a door")}
              </p>
            )}
          </CardContent>
        </Card>

        {/* dimensions */}
        <Card>
          <CardContent className="space-y-3 p-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Ruler className="size-4 text-primary" /> {L("الأبعاد (مم)", "Dimensions (mm)")}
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
                <span dir="ltr">{limits.minWidthMm}–{limits.maxWidthMm}</span> ·{" "}
                {L("العمق", "D")}{" "}
                <span dir="ltr">{limits.minDepthMm}–{limits.maxDepthMm}</span> ·{" "}
                {L("الارتفاع", "H")}{" "}
                <span dir="ltr">{limits.minHeightMm}–{limits.maxHeightMm}</span>{" "}
                {L("مم", "mm")}
              </p>
            )}
          </CardContent>
        </Card>

        {/* doors */}
        <Card>
          <CardContent className="space-y-3 p-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <DoorOpen className="size-4 text-primary" /> {L("الأبواب", "Doors")}
            </div>
            {doors.length === 0 && (
              <p className="text-xs text-muted-foreground">
                {L("أضف بابًا واحدًا على الأقل.", "Add at least one door.")}
              </p>
            )}
            <ul className="space-y-2">
              {doors.map((d, i) => (
                <li
                  key={d.id}
                  className={cn(
                    "flex items-center gap-3 rounded-lg border p-2",
                    d.id === selectedDoorId ? "border-primary/50 bg-primary/5" : "border-border",
                  )}
                  onClick={() => selectDoor(d.id)}
                >
                  <span className="text-xs font-medium text-foreground">
                    {L("باب", "Door")} {i + 1} · {L(WALL_LABELS[d.wall][0], WALL_LABELS[d.wall][1])}
                  </span>
                  <label className="ms-auto flex items-center gap-1 text-xs text-muted-foreground" dir="ltr">
                    <span>{L("عرض", "W")}</span>
                    <input
                      type="number"
                      value={d.widthMm}
                      step={10}
                      min={400}
                      onChange={(e) => setDoorWidth(d.id, Number(e.target.value))}
                      className="h-8 w-20 rounded-md border border-border bg-card px-2 text-xs"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      removeDoor(d.id);
                    }}
                    className="rounded-md p-1.5 text-destructive hover:bg-destructive-soft"
                    aria-label={L("حذف الباب", "Remove door")}
                  >
                    <Trash2 className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>

      {/* Right: materials + price */}
      <div className="space-y-4 lg:sticky lg:top-24 lg:self-start">
        <Card>
          <CardContent className="p-4">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-foreground">
              <Layers className="size-4 text-primary" /> {L("الخامات", "Materials")}
            </div>
            <StepHint className="mb-3">{t.guidance.cabin.materialsTip}</StepHint>
            <MaterialPalette />
          </CardContent>
        </Card>

        {/* live price */}
        <Card className="border-primary/20">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">
                {L("السعر التقديري", "Estimated price")}
              </span>
              <span className="rounded-full bg-info-soft px-2 py-0.5 text-[11px] text-info">
                {L("يُؤكَّد عند المراجعة", "Confirmed at review")}
              </span>
            </div>
            <div className="mt-1 text-2xl font-bold text-foreground" dir="ltr">
              {price.manufacturerPrice.toLocaleString()} {price.currency}
            </div>
            <dl className="mt-3 space-y-1 text-xs text-muted-foreground">
              {[
                [L("الأساس", "Base"), price.breakdown.base],
                [L("الجدران", "Walls"), price.breakdown.wall],
                [L("السقف", "Ceiling"), price.breakdown.ceiling],
                [L("الأرضية", "Floor"), price.breakdown.floor],
                [L("الأبواب", "Doors"), price.breakdown.doors],
              ].map(([label, val]) => (
                <div key={label as string} className="flex justify-between">
                  <dt>{label}</dt>
                  <dd dir="ltr">{(val as number).toLocaleString()} {price.currency}</dd>
                </div>
              ))}
            </dl>
            <Button
              type="button"
              className="mt-4 w-full"
              size="lg"
              disabled={!validation.ok}
              onClick={onContinue}
            >
              {L("متابعة للمراجعة", "Continue to review")}
            </Button>
            {!validation.ok && (
              <p className="mt-2 text-center text-xs text-muted-foreground">
                {L("أكمل الأبعاد والخامات وأضف بابًا.", "Complete dimensions, materials and add a door.")}
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
