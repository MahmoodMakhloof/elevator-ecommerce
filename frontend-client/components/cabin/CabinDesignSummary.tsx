"use client";

import { useI18n } from "@/lib/i18n";
import { swatchColor } from "@/lib/cabin/swatch";
import type { Dimensions, DoorPlacement } from "@/lib/cabin/geometry";
import { CabinPlanView } from "./CabinPlanView";
import { CabinElevationView } from "./CabinElevationView";

export interface CabinSummarySelection {
  name?: string;
  nameAr?: string | null;
  price?: number;
}

export interface CabinSummaryData {
  dimensions: Dimensions;
  doors: DoorPlacement[];
  selections?: {
    wall?: CabinSummarySelection;
    ceiling?: CabinSummarySelection;
    floor?: CabinSummarySelection;
    doorStyle?: CabinSummarySelection;
  };
  currency?: string;
}

/** Read-only rendering of a cabin design — used on review + order pages. */
export function CabinDesignSummary({ data }: { data: CabinSummaryData }) {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);
  const sel = data.selections ?? {};
  const label = (s?: CabinSummarySelection) =>
    !s ? "—" : locale === "ar" && s.nameAr ? s.nameAr : s.name ?? "—";

  const colors = {
    wall: swatchColor(sel.wall),
    ceiling: swatchColor(sel.ceiling),
    floor: swatchColor(sel.floor),
    door: swatchColor(sel.doorStyle),
  };

  const rows: Array<[string, CabinSummarySelection | undefined]> = [
    [L("خامة الجدران", "Wall material"), sel.wall],
    [L("السقف", "Ceiling"), sel.ceiling],
    [L("الأرضية / الرخامة", "Floor / Marble"), sel.floor],
    [L("نمط الباب", "Door style"), sel.doorStyle],
  ];

  return (
    <div className="grid gap-5 md:grid-cols-2">
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-lg border border-border p-2">
          <p className="mb-1 text-center text-[11px] font-medium text-muted-foreground">
            {L("مسقط أفقي", "Top view")}
          </p>
          <CabinPlanView
            dimensions={data.dimensions}
            doors={data.doors}
            wallColor={colors.wall}
            addMode={false}
            selectedDoorId={null}
            onPlaceDoor={() => {}}
            onMoveDoor={() => {}}
            onSelectDoor={() => {}}
          />
        </div>
        <div className="rounded-lg border border-border p-2">
          <p className="mb-1 text-center text-[11px] font-medium text-muted-foreground">
            {L("واجهة", "Front")}
          </p>
          <CabinElevationView
            dimensions={data.dimensions}
            doors={data.doors}
            wallColor={colors.wall}
            ceilingColor={colors.ceiling}
            floorColor={colors.floor}
            doorColor={colors.door}
          />
        </div>
      </div>

      <div className="space-y-3">
        <div className="rounded-lg border border-border p-3">
          <p className="text-xs font-medium text-muted-foreground">{L("الأبعاد", "Dimensions")}</p>
          <p className="mt-1 text-sm font-semibold text-foreground" dir="ltr">
            {data.dimensions.widthMm} × {data.dimensions.depthMm} × {data.dimensions.heightMm} mm
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {data.doors.length} {L("باب/أبواب", "door(s)")}
          </p>
        </div>
        <dl className="divide-y divide-border rounded-lg border border-border">
          {rows.map(([k, s]) => (
            <div key={k} className="flex items-center justify-between gap-3 px-3 py-2">
              <dt className="text-xs text-muted-foreground">{k}</dt>
              <dd className="flex items-center gap-2 text-sm font-medium text-foreground">
                {s && (
                  <span
                    className="h-4 w-4 rounded border border-border-strong/40"
                    style={{ backgroundColor: swatchColor(s) }}
                  />
                )}
                <span>{label(s)}</span>
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
