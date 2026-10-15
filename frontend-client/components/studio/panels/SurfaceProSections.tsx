"use client";

import {
  FLOOR_BORDER_MAX,
  FLOOR_DEFAULT,
  FLOOR_PATTERNS,
  GRID_MAX,
  LIGHT_LAYOUTS,
  LIGHTS_DEFAULT,
  LINEAR_DIRECTIONS,
  maxCeilingDrop,
  SPOT_MAX_MM,
  SPOT_MIN_MM,
  type CeilingLights,
} from "@/lib/cabin/layout-pro";
import { groupForSlot } from "@/lib/cabin/slots";
import { useStudioText, type StudioKey } from "@/lib/cabin/studio-i18n";
import { useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import { useStudioUiStore } from "@/lib/store/studioUi.store";
import { fill } from "../tools";
import { OptionSwatchGrid } from "./OptionSwatchGrid";
import { ProGroup } from "./ProGroup";
import { IssueRow, NumberField, Segmented, ToggleRow, ValueSlider } from "./shared";
import { STEEL } from "./WallProSection";

const ALUMINIUM = { id: "", groupId: "", code: "ALUMINIUM", name: "Aluminium", sortOrder: 0, specs: { colorHex: "#c9ced3", finish: "METAL", metalness: 0.8, roughness: 0.35 } };
/** The border / pattern with no floor finish chosen: the 3D view's dark contrast. */
const CONTRAST = { id: "", groupId: "", code: "DARK_CONTRAST", name: "Dark contrast", sortOrder: 0, specs: { colorHex: "#2b2e33", finish: "STONE", metalness: 0.1, roughness: 0.4 } };

/** The live layout, re-rendering on every layout or car change. */
function useLiveLayout() {
  useCabinDesignStore((s) => s.layout);
  useCabinDesignStore((s) => s.layoutPlaced);
  useCabinDesignStore((s) => s.doors);
  useCabinDesignStore((s) => s.dimensions);
  return useCabinDesignStore.getState().effectiveLayout();
}

/**
 * Pro, ceiling: the light layout (a spot grid, linear strips, a centre panel
 * or a perimeter ring) in place of the ceiling option's own lights, a
 * perimeter frame and a suspended (lowered) ceiling.
 */
export function CeilingProSection() {
  const t = useStudioText();
  const pro = useStudioUiStore((s) => s.mode === "pro");
  const layout = useLiveLayout();
  const catalog = useCabinDesignStore((s) => s.catalog);
  const doors = useCabinDesignStore((s) => s.doors);
  const dims = useCabinDesignStore((s) => s.dimensions);
  if (!pro) return null;
  const store = useCabinDesignStore.getState();
  const c = layout.ceiling ?? null;
  const l = c?.lights ?? null;
  const wallGroup = groupForSlot(catalog, "WALL");
  const maxDrop = maxCeilingDrop(doors, dims.heightMm);
  const setLights = (patch: Partial<CeilingLights>) => store.setCeilingSpec({ lights: { ...(l ?? LIGHTS_DEFAULT), ...patch } });
  const issues = store.layoutIssues().filter((i) => i.element === "CEILING");
  const lightSummary = !l
    ? t("pro.lights.own")
    : l.layout === "SPOTS"
      ? `${t("pro.lights.SPOTS")} ${l.rows}×${l.cols}`
      : l.layout === "LINEAR"
        ? `${t("pro.lights.LINEAR")} ×${l.count}`
        : t(`pro.lights.${l.layout}` as StudioKey);
  const moveDrop = (dropMm: number) => {
    const s = useCabinDesignStore.getState();
    s.setLayout({ ceiling: { ...(s.effectiveLayout().ceiling ?? { lights: null, frameOptionId: null, dropMm: 0 }), dropMm } }, { checkpoint: false });
  };

  return (
    <div className="space-y-2">
      {issues.map((issue, i) => (
        <IssueRow key={`${issue.code}-${i}`} issue={issue} />
      ))}
      <ProGroup id="ceiling-lights" title={t("pro.lights.title")} summary={lightSummary}>
        <ToggleRow label={t("pro.lights.custom")} hint={t("pro.lights.hint")} checked={!!l} onChange={(on) => store.setCeilingSpec({ lights: on ? LIGHTS_DEFAULT : null })} />
        {l && (
          <>
            <Segmented
              label={t("pro.lights.layout")}
              value={l.layout}
              onChange={(v) => setLights({ layout: v })}
              options={LIGHT_LAYOUTS.map((v) => ({ value: v, label: t(`pro.lights.${v}` as StudioKey) }))}
            />
            {l.layout === "SPOTS" && (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <NumberField label={t("pro.lights.rows")} value={l.rows} min={1} max={GRID_MAX} step={1} onCommit={(rows) => setLights({ rows })} />
                  <NumberField label={t("pro.lights.cols")} value={l.cols} min={1} max={GRID_MAX} step={1} onCommit={(cols) => setLights({ cols })} />
                </div>
                <div className="space-y-1.5">
                  <span className="text-xs font-medium text-muted-foreground">{t("pro.lights.spot")}</span>
                  <ValueSlider
                    label={t("pro.lights.spot")}
                    value={l.spotDiameterMm}
                    min={SPOT_MIN_MM}
                    max={SPOT_MAX_MM}
                    step={5}
                    unit={t("unit.mm")}
                    onMove={(spotDiameterMm) => {
                      const s = useCabinDesignStore.getState();
                      const now = s.effectiveLayout().ceiling;
                      if (now?.lights) s.setLayout({ ceiling: { ...now, lights: { ...now.lights, spotDiameterMm } } }, { checkpoint: false });
                    }}
                  />
                </div>
              </>
            )}
            {l.layout === "LINEAR" && (
              <>
                <NumberField label={t("pro.lights.count")} value={l.count} min={1} max={GRID_MAX} step={1} onCommit={(count) => setLights({ count })} />
                <Segmented
                  label={t("pro.lights.direction")}
                  value={l.direction}
                  onChange={(direction) => setLights({ direction })}
                  options={LINEAR_DIRECTIONS.map((v) => ({ value: v, label: t(`pro.lights.${v}` as StudioKey) }))}
                />
              </>
            )}
          </>
        )}
      </ProGroup>

      <ProGroup
        id="ceiling-frame"
        title={t("pro.ceiling.frameDrop")}
        summary={[c?.frameOptionId ? t("pro.ceiling.framed") : null, c?.dropMm ? fill(t("pro.ceiling.dropped"), { n: c.dropMm }) : null].filter(Boolean).join(" · ") || t("pro.off")}
      >
        <div className="space-y-1.5">
          <span className="text-xs font-medium text-muted-foreground">{t("pro.ceiling.drop")}</span>
          <ValueSlider label={t("pro.ceiling.drop")} value={c?.dropMm ?? 0} min={0} max={maxDrop} unit={t("unit.mm")} onMove={moveDrop} />
          <p className="text-[11px] text-muted-foreground">{fill(t("pro.ceiling.clear"), { n: dims.heightMm - (c?.dropMm ?? 0) })}</p>
        </div>
        {wallGroup && (
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-muted-foreground">{t("pro.ceiling.frame")}</span>
            <OptionSwatchGrid
              group={wallGroup}
              label={t("pro.ceiling.frame")}
              variant="compact"
              value={c?.frameOptionId ?? null}
              onChoose={(frameOptionId) => store.setCeilingSpec({ frameOptionId })}
              noneLabel={t("pro.none")}
            />
          </div>
        )}
      </ProGroup>
    </div>
  );
}

/** Pro, floor: an inlay border, a pattern (checker, diagonal, runner) and the door sill's finish. */
export function FloorProSection() {
  const t = useStudioText();
  const pro = useStudioUiStore((s) => s.mode === "pro");
  const layout = useLiveLayout();
  const catalog = useCabinDesignStore((s) => s.catalog);
  if (!pro) return null;
  const store = useCabinDesignStore.getState();
  const f = layout.floor ?? null;
  const shown = f ?? { ...FLOOR_DEFAULT, borderMm: 0 };
  const floorGroup = groupForSlot(catalog, "FLOOR");
  const wallGroup = groupForSlot(catalog, "WALL");
  const issues = store.layoutIssues().filter((i) => i.element === "FLOOR");
  const moveBorder = (borderMm: number) => {
    const s = useCabinDesignStore.getState();
    s.setLayout({ floor: { ...(s.effectiveLayout().floor ?? { ...FLOOR_DEFAULT, borderMm: 0 }), borderMm } }, { checkpoint: false });
  };
  return (
    <div className="space-y-2">
      {issues.map((issue, i) => (
        <IssueRow key={`${issue.code}-${i}`} issue={issue} />
      ))}
      <ProGroup
        id="floor-inlay"
        title={t("pro.floor.title")}
        summary={[shown.borderMm ? fill(t("pro.floor.bordered"), { n: shown.borderMm }) : null, shown.pattern !== "PLAIN" ? t(`pro.pattern.${shown.pattern}` as StudioKey) : null].filter(Boolean).join(" · ") || t("pro.off")}
      >
        <div className="space-y-1.5">
          <span className="text-xs font-medium text-muted-foreground">{t("pro.floor.border")}</span>
          <ValueSlider label={t("pro.floor.border")} value={shown.borderMm} min={0} max={FLOOR_BORDER_MAX} unit={t("unit.mm")} onMove={moveBorder} />
        </div>
        <div className="space-y-1.5">
          <span className="text-xs font-medium text-muted-foreground">{t("pro.floor.pattern")}</span>
          <Segmented
            label={t("pro.floor.pattern")}
            value={shown.pattern}
            onChange={(pattern) => store.setFloorSpec({ ...shown, pattern })}
            options={FLOOR_PATTERNS.map((v) => ({ value: v, label: t(`pro.pattern.${v}` as StudioKey) }))}
          />
        </div>
        {floorGroup && (shown.borderMm > 0 || shown.pattern !== "PLAIN") && (
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-muted-foreground">{t("pro.floor.accent")}</span>
            <OptionSwatchGrid
              group={floorGroup}
              label={t("pro.floor.accent")}
              variant="compact"
              value={shown.borderOptionId}
              onChoose={(borderOptionId) => store.setFloorSpec({ ...shown, borderOptionId })}
              noneLabel={t("pro.floor.contrast")}
              noneOption={CONTRAST}
            />
          </div>
        )}
      </ProGroup>
      <ProGroup id="floor-sill" title={t("pro.sill.title")} summary={shown.sillOptionId ? t("pro.custom") : t("pro.sill.default")}>
        {wallGroup && (
          <OptionSwatchGrid
            group={wallGroup}
            label={t("pro.sill.title")}
            variant="compact"
            value={shown.sillOptionId}
            onChoose={(sillOptionId) => store.setFloorSpec({ ...shown, sillOptionId })}
            noneLabel={t("pro.sill.default")}
            noneOption={ALUMINIUM}
          />
        )}
      </ProGroup>
    </div>
  );
}

export { STEEL };
