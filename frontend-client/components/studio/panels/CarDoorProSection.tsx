"use client";

import { cabinCarriesDoorLeaves } from "@/lib/cabin/geometry";
import {
  CAR_DOOR_DEFAULT,
  DOOR_STYLES,
  VISION_DEFAULT,
  VISION_MIN_H,
  VISION_MIN_W,
  visionMaxTop,
  visionMaxWidth,
  type VisionPanel,
} from "@/lib/cabin/layout-pro";
import { groupForSlot } from "@/lib/cabin/slots";
import { useStudioText, type StudioKey } from "@/lib/cabin/studio-i18n";
import { useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import { OptionSwatchGrid } from "./OptionSwatchGrid";
import { ProGroup } from "./ProGroup";
import { IssueRow, NumberField, PanelNote, Segmented, ToggleRow } from "./shared";

/**
 * Pro, doors: the car door's panel style (plain, hairline-etched, patterned),
 * a glass vision window in each leaf and the door frame / jamb finish.
 */
export function CarDoorProSection() {
  const t = useStudioText();
  useCabinDesignStore((s) => s.layout);
  useCabinDesignStore((s) => s.layoutPlaced);
  const doors = useCabinDesignStore((s) => s.doors);
  const dims = useCabinDesignStore((s) => s.dimensions);
  const catalog = useCabinDesignStore((s) => s.catalog);
  const leaves = cabinCarriesDoorLeaves(useCabinDesignStore((s) => s.elevatorType));
  const store = useCabinDesignStore.getState();
  const spec = store.effectiveLayout().carDoor ?? null;
  const shown = spec ?? CAR_DOOR_DEFAULT;
  const v = shown.vision;
  const wallGroup = groupForSlot(catalog, "WALL");
  const maxW = visionMaxWidth(doors);
  const maxTop = visionMaxTop(doors, dims.heightMm);
  const setVision = (patch: Partial<VisionPanel>) => store.setCarDoorSpec({ vision: { ...(v ?? VISION_DEFAULT), ...patch } });
  const issues = store.layoutIssues().filter((i) => i.code === "VISION_SIZE" || i.code === "DOOR_FRAME_FINISH_UNKNOWN");

  return (
    <div className="space-y-2">
      {issues.map((issue, i) => (
        <IssueRow key={`${issue.code}-${i}`} issue={issue} />
      ))}
      {!leaves && <PanelNote>{t("pro.door.supplied")}</PanelNote>}
      <ProGroup
        id="car-door"
        title={t("pro.door.title")}
        summary={[t(`pro.doorStyle.${shown.style}` as StudioKey), v ? t("pro.door.withVision") : null].filter(Boolean).join(" · ")}
      >
        <div className="space-y-1.5">
          <span className="text-xs font-medium text-muted-foreground">{t("pro.door.style")}</span>
          <Segmented
            label={t("pro.door.style")}
            value={shown.style}
            onChange={(style) => store.setCarDoorSpec({ style })}
            options={DOOR_STYLES.map((s) => ({ value: s, label: t(`pro.doorStyle.${s}` as StudioKey) }))}
          />
        </div>
        <ToggleRow
          label={t("pro.door.vision")}
          hint={t("pro.door.visionHint")}
          checked={!!v}
          onChange={(on) =>
            store.setCarDoorSpec({
              vision: on ? { ...VISION_DEFAULT, widthMm: Math.min(VISION_DEFAULT.widthMm, maxW), heightMm: Math.min(VISION_DEFAULT.heightMm, maxTop - VISION_DEFAULT.bottomMm) } : null,
            })
          }
        />
        {v && (
          <div className="grid grid-cols-3 gap-2">
            <NumberField label={t("layout.width")} value={v.widthMm} min={VISION_MIN_W} max={maxW} unit={t("unit.mm")} onCommit={(widthMm) => setVision({ widthMm })} />
            <NumberField label={t("layout.height")} value={v.heightMm} min={VISION_MIN_H} max={Math.max(VISION_MIN_H, maxTop - v.bottomMm)} unit={t("unit.mm")} onCommit={(heightMm) => setVision({ heightMm })} />
            <NumberField label={t("layout.fromFloor")} value={v.bottomMm} min={300} max={Math.max(300, maxTop - v.heightMm)} unit={t("unit.mm")} onCommit={(bottomMm) => setVision({ bottomMm })} />
          </div>
        )}
      </ProGroup>
      {wallGroup && (
        <ProGroup id="door-jamb" title={t("pro.door.jamb")} summary={shown.frameOptionId ? t("pro.custom") : t("pro.door.jambDefault")}>
          <OptionSwatchGrid
            group={wallGroup}
            label={t("pro.door.jamb")}
            variant="compact"
            value={shown.frameOptionId}
            onChoose={(frameOptionId) => store.setCarDoorSpec({ frameOptionId })}
            noneLabel={t("pro.door.jambDefault")}
            noneOption={undefined}
          />
        </ProGroup>
      )}
    </div>
  );
}
