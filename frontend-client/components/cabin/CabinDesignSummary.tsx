"use client";

import { useI18n } from "@/lib/i18n";
import { pluralAr } from "@/lib/i18n/plural";
import { finishGroupName } from "@/lib/cabin/finish-labels";
import { swatchColor } from "@/lib/cabin/swatch";
import type { CopPlacement, Dimensions, DoorPlacement } from "@/lib/cabin/geometry";
import type { ElevatorType } from "@/lib/cabin/types";
import { CabinPlanView } from "./CabinPlanView";
import { CabinElevationView } from "./CabinElevationView";

const WALL_NAMES: Record<CopPlacement["wall"], [string, string]> = {
  FRONT: ["الجدار الأمامي", "Front wall"],
  BACK: ["الجدار الخلفي", "Back wall"],
  LEFT: ["الجدار الأيسر", "Left wall"],
  RIGHT: ["الجدار الأيمن", "Right wall"],
};

export interface CabinSummarySelection {
  name?: string;
  nameAr?: string | null;
  price?: number;
}

/** One line of the design, as the customer chose it. */
export interface CabinSummaryRow {
  groupCode: string;
  groupName: string;
  groupNameAr?: string | null;
  optionName: string;
  optionNameAr?: string | null;
  /** The finish's own colour; without it, one is guessed from its name. */
  color?: string;
  amount?: number;
}

export interface CabinSummaryData {
  /** Decides whether the plan draws door leaves (HOME only). Omitted ⇒ PASSENGER. */
  elevatorType?: ElevatorType;
  dimensions: Dimensions;
  doors: DoorPlacement[];
  /** Control panel position; null on designs made before it could be placed. */
  cop?: CopPlacement | null;
  /** Whatever the customer chose, in catalog order. Not a fixed set of slots. */
  rows: CabinSummaryRow[];
  currency?: string;
}

/**
 * Read-only rendering of a cabin design — used on the review and order pages.
 *
 * The rows are whatever the catalog contained when the design was made, so an
 * order placed before a new option group existed still reads correctly.
 */
export function CabinDesignSummary({ data }: { data: CabinSummaryData }) {
  const { locale } = useI18n();
  const L = (ar: string, en: string) => (locale === "ar" ? ar : en);

  const named = (row?: CabinSummaryRow) =>
    !row ? undefined : { name: row.optionName, nameAr: row.optionNameAr };

  // The drawing knows how to paint four surfaces; it finds them by their stable
  // group codes and ignores any other group the design may carry.
  const colorOf = (row?: CabinSummaryRow) => row?.color ?? swatchColor(named(row));
  const byCode = (code: string) => colorOf(data.rows.find((r) => r.groupCode === code));
  const colors = {
    wall: byCode("WALL_MATERIAL"),
    ceiling: byCode("CEILING_DESIGN"),
    floor: byCode("FLOOR_MARBLE"),
    door: byCode("DOOR_STYLE"),
  };

  return (
    <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-lg border border-border p-2">
          <p className="mb-1 text-center text-xs font-medium text-text-muted">
            {L("مسقط أفقي", "Top view")}
          </p>
          <CabinPlanView
            elevatorType={data.elevatorType ?? "PASSENGER"}
            dimensions={data.dimensions}
            doors={data.doors}
            cop={data.cop}
            wallColor={colors.wall}
            addMode={false}
            readOnly
            selectedDoorId={null}
            onPlaceDoor={() => {}}
            onMoveDoor={() => {}}
            onSelectDoor={() => {}}
          />
        </div>
        <div className="rounded-lg border border-border p-2">
          <p className="mb-1 text-center text-xs font-medium text-text-muted">
            {L("واجهة", "Front")}
          </p>
          <CabinElevationView
            dimensions={data.dimensions}
            doors={data.doors}
            wallColor={colors.wall}
            ceilingColor={colors.ceiling}
            floorColor={colors.floor}
            doorColor={colors.door}
            cop={data.cop}
            copColumn={/COLUMN/i.test(data.rows.find((r) => r.groupCode === "CONTROL_PANEL")?.optionName ?? "")}
          />
        </div>
      </div>

      <div className="space-y-3">
        <div className="rounded-lg border border-border p-3">
          <p className="text-xs font-medium text-muted-foreground">{L("الأبعاد", "Dimensions")}</p>
          <p className="mt-1 text-sm font-semibold tabular-nums text-foreground">
            <bdi dir="ltr">
              {data.dimensions.widthMm} × {data.dimensions.depthMm} × {data.dimensions.heightMm}
            </bdi>{" "}
            {L("مم", "mm")}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {L(
              pluralAr(data.doors.length, { one: "باب واحد", two: "بابان", few: "أبواب", many: "بابًا", other: "باب" }),
              data.doors.length === 1 ? "1 door" : `${data.doors.length} doors`,
            )}
          </p>
          {data.cop && (
            <p className="mt-1 text-xs text-muted-foreground">
              {L("لوحة التحكم", "Control panel")}: {L(WALL_NAMES[data.cop.wall][0], WALL_NAMES[data.cop.wall][1])}
              {" · "}
              {data.cop.offsetMm} {L("مم من ركن الجدار", "mm from the wall corner")}
            </p>
          )}
        </div>
        <dl className="divide-y divide-border rounded-lg border border-border">
          {data.rows.map((row) => (
            <div
              key={`${row.groupCode}-${row.optionName}`}
              className="flex items-center justify-between gap-3 px-3 py-2"
            >
              <dt className="text-xs text-muted-foreground">
                {finishGroupName(
                  data.elevatorType,
                  { code: row.groupCode, name: row.groupName, nameAr: row.groupNameAr },
                  locale === "ar" ? "ar" : "en",
                )}
              </dt>
              <dd className="flex items-center gap-2 text-sm font-medium text-foreground">
                <span
                  className="h-4 w-4 rounded border border-border-strong/40"
                  style={{ backgroundColor: colorOf(row) }}
                />
                <span>
                  {locale === "ar" && row.optionNameAr ? row.optionNameAr : row.optionName}
                </span>
              </dd>
            </div>
          ))}
          {data.rows.length === 0 && (
            <p className="px-3 py-2 text-xs text-muted-foreground">
              {L("لا توجد اختيارات مسجلة.", "No selections recorded.")}
            </p>
          )}
        </dl>
      </div>
    </div>
  );
}
