"use client";

import { useMemo } from "react";
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CabinDrawing } from "@/components/cabin/CabinDrawing";
import { COP_WIDTH_MM } from "@/lib/cabin/geometry";
import { landingSheet } from "@/lib/cabin/drawings";
import {
  LANDING_DEFAULT,
  LANDING_FRAMES,
  LANDING_INDICATORS,
  LOP_HEIGHT_MAX,
  LOP_HEIGHT_MIN,
  LOP_SIDES,
  LOP_STYLES,
  type LandingFrame,
} from "@/lib/cabin/layout-pro";
import { groupForSlot } from "@/lib/cabin/slots";
import { useStudioText, type StudioKey } from "@/lib/cabin/studio-i18n";
import { useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import { useStudioUiStore } from "@/lib/store/studioUi.store";
import { cn } from "@/lib/utils";
import { fill } from "../tools";
import { OptionSwatchGrid } from "./OptionSwatchGrid";
import { ProGroup } from "./ProGroup";
import { IssueRow, PanelNote, PanelSection, Segmented, ValueSlider, rovingRadioKeyDown, rovingTabIndex } from "./shared";
import { STEEL } from "./WallProSection";

/** A tiny elevation of each frame style: door, architrave, a portal's header. */
function FrameGlyph({ frame }: { frame: LandingFrame }) {
  const fw = frame === "NARROW" ? 3 : frame === "WIDE" ? 7 : 11;
  const header = frame === "PORTAL" ? 14 : fw;
  return (
    <svg viewBox="0 0 64 56" aria-hidden className="h-12 w-full">
      <rect x="2" y="2" width="60" height="52" rx="2" className="fill-muted" />
      <rect x={22 - fw} y={54 - 38 - header} width={20 + 2 * fw} height={38 + header} className="fill-muted-foreground/60" />
      {frame === "PORTAL" && <rect x={22 - fw - 3} y={54 - 38 - header - 3} width={20 + 2 * fw + 6} height={4} className="fill-muted-foreground/80" />}
      <rect x="22" y="16" width="20" height="38" className="fill-card stroke-border-strong" strokeWidth="0.8" />
      <line x1="32" y1="16" x2="32" y2="54" className="stroke-border-strong" strokeWidth="0.8" />
      <rect x={frame === "NARROW" ? 46 : 50} y="30" width="3" height="7" rx="1" className="fill-electric" />
    </svg>
  );
}

/**
 * «من بره — الدور»: the landing outside the car. Both modes pick the door
 * frame (architrave) style; Pro adds its finish, the hall call station, the
 * lantern / floor display and a preview of the landing wall's finish. The 3D
 * view turns to the entrance while this tool is open; the landing elevation
 * below is the one the spec sheet prints.
 */
export function LandingPanel() {
  const t = useStudioText();
  const pro = useStudioUiStore((s) => s.mode === "pro");
  useCabinDesignStore((s) => s.layoutPlaced);
  const raw = useCabinDesignStore((s) => s.layout?.landing ?? null);
  const doors = useCabinDesignStore((s) => s.doors);
  const dims = useCabinDesignStore((s) => s.dimensions);
  const elevatorType = useCabinDesignStore((s) => s.elevatorType);
  const catalog = useCabinDesignStore((s) => s.catalog);
  const store = useCabinDesignStore.getState();
  const spec = raw ?? LANDING_DEFAULT;
  const wallGroup = groupForSlot(catalog, "WALL");
  const issues = store.layoutIssues().filter((i) => i.element === "LANDING");
  const sheet = useMemo(
    () => landingSheet({ elevatorType, dimensions: dims, doors, cop: null, copWidthMm: COP_WIDTH_MM, layout: { ...store.effectiveLayout(), landing: spec } }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [elevatorType, dims, doors, spec],
  );
  const current = LANDING_FRAMES.indexOf(spec.frame);
  const moveLop = (heightMm: number) => {
    const s = useCabinDesignStore.getState();
    const now = s.effectiveLayout().landing ?? LANDING_DEFAULT;
    s.setLayout({ landing: { ...now, lop: { ...now.lop, heightMm } } }, { checkpoint: false });
  };

  if (!doors.length) return <PanelNote>{t("pro.landing.noDoor")}</PanelNote>;

  return (
    <div className="space-y-5">
      {issues.map((issue, i) => (
        <IssueRow key={`${issue.code}-${i}`} issue={issue} />
      ))}
      <PanelSection
        title={t("pro.landing.frame")}
        aside={
          raw && (
            <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => store.setLandingSpec(null)}>
              <RotateCcw aria-hidden className="size-3.5" />
              {t("pro.reset")}
            </Button>
          )
        }
      >
        <div
          role="radiogroup"
          aria-label={t("pro.landing.frame")}
          onKeyDown={(e) => rovingRadioKeyDown(e, LANDING_FRAMES.length, raw ? current : -1, (i) => store.setLandingSpec({ frame: LANDING_FRAMES[i] }))}
          className="grid grid-cols-3 gap-2"
        >
          {LANDING_FRAMES.map((frame, i) => {
            const on = !!raw && spec.frame === frame;
            return (
              <button
                key={frame}
                type="button"
                role="radio"
                aria-checked={on}
                tabIndex={rovingTabIndex(i, raw ? current : -1)}
                onClick={() => store.setLandingSpec({ frame })}
                className={cn(
                  "flex flex-col items-center gap-1 rounded-lg border p-2 text-xs font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                  on ? "border-primary bg-accent text-foreground ring-1 ring-primary" : "border-border bg-card text-muted-foreground hover:border-border-strong hover:text-foreground",
                )}
              >
                <FrameGlyph frame={frame} />
                {t(`pro.frame.${frame}` as StudioKey)}
              </button>
            );
          })}
        </div>
        <p className="text-[11px] leading-relaxed text-muted-foreground">{t("pro.landing.hint")}</p>
      </PanelSection>

      {pro && (
        <div className="space-y-2">
          {wallGroup && (
            <ProGroup id="landing-frame-finish" title={t("pro.landing.frameFinish")} summary={spec.frameOptionId ? t("pro.custom") : t("pro.steel")}>
              <OptionSwatchGrid
                group={wallGroup}
                label={t("pro.landing.frameFinish")}
                variant="compact"
                value={spec.frameOptionId}
                onChoose={(frameOptionId) => store.setLandingSpec({ frameOptionId })}
                noneLabel={t("pro.steel")}
                noneOption={STEEL}
              />
            </ProGroup>
          )}
          <ProGroup
            id="landing-lop"
            title={t("pro.lop.title")}
            summary={`${t(`pro.lop.${spec.lop.style}` as StudioKey)} · ${t(`pro.side.${spec.lop.side}` as StudioKey)} · ${fill(t("pro.atHeight"), { n: spec.lop.heightMm })}`}
          >
            <Segmented label={t("pro.lop.style")} value={spec.lop.style} onChange={(style) => store.setLandingSpec({ lop: { style } })} options={LOP_STYLES.map((v) => ({ value: v, label: t(`pro.lop.${v}` as StudioKey) }))} />
            <Segmented label={t("pro.lop.side")} value={spec.lop.side} onChange={(side) => store.setLandingSpec({ lop: { side } })} options={LOP_SIDES.map((v) => ({ value: v, label: t(`pro.side.${v}` as StudioKey) }))} />
            <div className="space-y-1.5">
              <span className="text-xs font-medium text-muted-foreground">{t("pro.lop.height")}</span>
              <ValueSlider label={t("pro.lop.height")} value={spec.lop.heightMm} min={LOP_HEIGHT_MIN} max={LOP_HEIGHT_MAX} unit={t("unit.mm")} onMove={moveLop} />
            </div>
          </ProGroup>
          <ProGroup id="landing-indicator" title={t("pro.indicator.title")} summary={t(`pro.indicator.${spec.indicator}` as StudioKey)}>
            <Segmented
              label={t("pro.indicator.title")}
              value={spec.indicator}
              onChange={(indicator) => store.setLandingSpec({ indicator })}
              options={LANDING_INDICATORS.map((v) => ({ value: v, label: t(`pro.indicator.${v}` as StudioKey) }))}
            />
          </ProGroup>
          {wallGroup && (
            <ProGroup id="landing-wall" title={t("pro.landing.wall")} summary={spec.wallOptionId ? t("pro.custom") : t("pro.landing.plaster")}>
              <p className="text-[11px] leading-relaxed text-muted-foreground">{t("pro.landing.wallHint")}</p>
              <OptionSwatchGrid
                group={wallGroup}
                label={t("pro.landing.wall")}
                variant="compact"
                value={spec.wallOptionId}
                onChoose={(wallOptionId) => store.setLandingSpec({ wallOptionId })}
                noneLabel={t("pro.landing.plaster")}
              />
            </ProGroup>
          )}
        </div>
      )}

      <PanelSection title={t("pro.landing.drawing")}>
        <div className="rounded-lg border border-border bg-muted/30 p-2" data-landing-drawing>
          <CabinDrawing sheet={sheet} className="h-48 w-full text-foreground/85" />
        </div>
      </PanelSection>
    </div>
  );
}
