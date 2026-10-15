"use client";

import { wallLengthMm, type WallId } from "@/lib/cabin/geometry";
import { wallTreatment } from "@/lib/cabin/layout";
import {
  CORNER_PROFILES,
  CORNERS_DEFAULT,
  JOINTS,
  PANEL_WIDTH_MAX,
  PANEL_WIDTH_MIN,
  panelCount,
  PANELS_DEFAULT,
  PANELS_MAX,
  PANELS_MIN,
  RAIL_DEFAULT,
  RAIL_MARGIN_MM,
  RAIL_SIZE_MAX,
  RAIL_SIZE_MIN,
  type WallPanels,
  type WallRail,
} from "@/lib/cabin/layout-pro";
import { groupForSlot } from "@/lib/cabin/slots";
import { useStudioText, type StudioKey } from "@/lib/cabin/studio-i18n";
import { useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import { fill } from "../tools";
import { OptionSwatchGrid } from "./OptionSwatchGrid";
import { ProGroup } from "./ProGroup";
import { NumberField, Segmented, ToggleRow, ValueSlider } from "./shared";

/** Brushed steel: what a strip, rail or trim is with no finish chosen. */
export const STEEL = { id: "", groupId: "", code: "STAINLESS_BRUSHED", name: "Brushed steel", sortOrder: 0 };

/**
 * Pro, one wall: its vertical panelisation (how many panels or how wide,
 * the joint between them and the strip's finish) and a horizontal mid-rail
 * / bumper. Both render as real seams and bands in 3D and in the elevations.
 */
export function WallProSections({ wall }: { wall: WallId }) {
  const t = useStudioText();
  useCabinDesignStore((s) => s.layout);
  useCabinDesignStore((s) => s.layoutPlaced);
  const dims = useCabinDesignStore((s) => s.dimensions);
  const catalog = useCabinDesignStore((s) => s.catalog);
  const store = useCabinDesignStore.getState();
  const tr = wallTreatment(store.effectiveLayout(), wall);
  const wallGroup = groupForSlot(catalog, "WALL");
  const len = wallLengthMm(wall, dims);
  const p = tr.panels ?? null;
  const r = tr.rail ?? null;
  const setPanels = (patch: Partial<WallPanels>) => store.setWallPanels(wall, { ...(p ?? PANELS_DEFAULT), ...patch });
  const setRail = (patch: Partial<WallRail>) => store.setWallRail(wall, { ...(r ?? RAIL_DEFAULT), ...patch });
  const moveRail = (heightMm: number) => {
    const s = useCabinDesignStore.getState();
    const now = wallTreatment(s.effectiveLayout(), wall);
    if (!now.rail) return;
    s.setLayout({ walls: { ...(s.effectiveLayout().walls ?? {}), [wall]: { ...now, rail: { ...now.rail, heightMm } } } }, { checkpoint: false });
  };

  return (
    <div className="space-y-2">
      <ProGroup
        id={`panels:${wall}`}
        title={t("pro.panels.title")}
        summary={
          p
            ? `${fill(t("pro.panels.count"), { n: panelCount(p, len) })} · ${t(`pro.joint.${p.joint}` as StudioKey)}`
            : t("pro.off")
        }
      >
        <ToggleRow
          label={t("pro.panels.on")}
          hint={tr.glass ? t("pro.panels.glass") : t("pro.panels.hint")}
          checked={!!p}
          onChange={(on) => store.setWallPanels(wall, on ? PANELS_DEFAULT : null)}
        />
        {p && (
          <>
            <div className="space-y-1.5">
              <span className="text-xs font-medium text-muted-foreground">{t("pro.panels.by")}</span>
              <Segmented
                label={t("pro.panels.by")}
                value={p.widthMm ? "WIDTH" : "COUNT"}
                onChange={(by) => setPanels(by === "WIDTH" ? { widthMm: Math.round(len / panelCount(p, len)) } : { widthMm: null, count: panelCount(p, len) })}
                options={[
                  { value: "COUNT", label: t("pro.panels.byCount") },
                  { value: "WIDTH", label: t("pro.panels.byWidth") },
                ]}
              />
            </div>
            {p.widthMm ? (
              <NumberField
                label={t("pro.panels.width")}
                value={p.widthMm}
                min={PANEL_WIDTH_MIN}
                max={PANEL_WIDTH_MAX}
                unit={t("unit.mm")}
                hint={fill(t("pro.panels.result"), { n: panelCount(p, len), w: Math.round(len / panelCount(p, len)) })}
                onCommit={(widthMm) => setPanels({ widthMm })}
              />
            ) : (
              <NumberField
                label={t("pro.panels.number")}
                value={p.count}
                min={PANELS_MIN}
                max={PANELS_MAX}
                step={1}
                hint={fill(t("pro.panels.each"), { w: Math.round(len / p.count) })}
                onCommit={(count) => setPanels({ count })}
              />
            )}
            <div className="space-y-1.5">
              <span className="text-xs font-medium text-muted-foreground">{t("pro.joint.title")}</span>
              <Segmented
                label={t("pro.joint.title")}
                value={p.joint}
                onChange={(joint) => setPanels({ joint })}
                options={JOINTS.map((j) => ({ value: j, label: t(`pro.joint.${j}` as StudioKey) }))}
              />
            </div>
            {p.joint === "STEEL_STRIP" && wallGroup && (
              <div className="space-y-1.5">
                <span className="text-xs font-medium text-muted-foreground">{t("pro.joint.finish")}</span>
                <OptionSwatchGrid
                  group={wallGroup}
                  label={t("pro.joint.finish")}
                  variant="compact"
                  value={p.jointOptionId}
                  onChoose={(jointOptionId) => setPanels({ jointOptionId })}
                  noneLabel={t("pro.steel")}
                  noneOption={STEEL}
                />
              </div>
            )}
          </>
        )}
      </ProGroup>

      <ProGroup
        id={`rail:${wall}`}
        title={t("pro.rail.title")}
        summary={r ? `${fill(t("pro.atHeight"), { n: r.heightMm })} · ${r.sizeMm} ${t("unit.mm")}` : t("pro.off")}
      >
        <ToggleRow label={t("pro.rail.on")} hint={t("pro.rail.hint")} checked={!!r} onChange={(on) => store.setWallRail(wall, on ? RAIL_DEFAULT : null)} />
        {r && (
          <>
            <div className="space-y-1.5">
              <span className="text-xs font-medium text-muted-foreground">{t("pro.rail.height")}</span>
              <ValueSlider
                label={t("pro.rail.height")}
                value={r.heightMm}
                min={RAIL_MARGIN_MM}
                max={dims.heightMm - RAIL_MARGIN_MM}
                unit={t("unit.mm")}
                onMove={moveRail}
              />
            </div>
            <NumberField
              label={t("pro.rail.size")}
              value={r.sizeMm}
              min={RAIL_SIZE_MIN}
              max={RAIL_SIZE_MAX}
              step={5}
              unit={t("unit.mm")}
              onCommit={(sizeMm) => setRail({ sizeMm })}
            />
            {wallGroup && (
              <div className="space-y-1.5">
                <span className="text-xs font-medium text-muted-foreground">{t("pro.rail.finish")}</span>
                <OptionSwatchGrid
                  group={wallGroup}
                  label={t("pro.rail.finish")}
                  variant="compact"
                  value={r.optionId}
                  onChoose={(optionId) => setRail({ optionId })}
                  noneLabel={t("pro.steel")}
                  noneOption={STEEL}
                />
              </div>
            )}
          </>
        )}
      </ProGroup>
    </div>
  );
}

/** Pro, all walls: the trim on the car's four inside corners. */
export function CornersSection() {
  const t = useStudioText();
  useCabinDesignStore((s) => s.layout);
  useCabinDesignStore((s) => s.layoutPlaced);
  const catalog = useCabinDesignStore((s) => s.catalog);
  const store = useCabinDesignStore.getState();
  const c = store.effectiveLayout().corners ?? null;
  const shown = c ?? CORNERS_DEFAULT;
  const wallGroup = groupForSlot(catalog, "WALL");
  return (
    <ProGroup id="corners" title={t("pro.corners.title")} summary={t(`pro.corner.${shown.profile}` as StudioKey)}>
      <Segmented
        label={t("pro.corners.title")}
        value={shown.profile}
        onChange={(profile) => store.setCornerSpec(profile === "SQUARE" && !shown.optionId ? null : { profile })}
        options={CORNER_PROFILES.map((v) => ({ value: v, label: t(`pro.corner.${v}` as StudioKey) }))}
      />
      {shown.profile !== "SQUARE" && wallGroup && (
        <div className="space-y-1.5">
          <span className="text-xs font-medium text-muted-foreground">{t("pro.corners.finish")}</span>
          <OptionSwatchGrid
            group={wallGroup}
            label={t("pro.corners.finish")}
            variant="compact"
            value={shown.optionId}
            onChoose={(optionId) => store.setCornerSpec({ optionId })}
            noneLabel={t("pro.steel")}
            noneOption={STEEL}
          />
        </div>
      )}
    </ProGroup>
  );
}
