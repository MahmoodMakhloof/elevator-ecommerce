"use client";

import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  BRIGHTNESS_MAX,
  BRIGHTNESS_MIN,
  LIGHT_KELVIN,
  LIGHT_TEMPERATURES,
  LIGHTING_DEFAULT,
  type LightTemperature,
} from "@/lib/cabin/layout";
import { useStudioText } from "@/lib/cabin/studio-i18n";
import { useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import { useStudioUiStore } from "@/lib/store/studioUi.store";
import { cn } from "@/lib/utils";
import { PanelSection, Segmented, ToggleRow, ValueSlider, useStudioFocus } from "./shared";

/** The colour of each light temperature as a dot (light colours, drawn as-is like material colours). */
const DOT: Record<LightTemperature, string> = { WARM: "#ffc477", NEUTRAL: "#fff3dc", COOL: "#cfe0ff" };

/**
 * The lighting mood: light colour (warm / neutral / cool), and — Pro — the
 * brightness; a cove strip round the ceiling edge in both modes. Rendered
 * live in 3D; the factory reads it as the LED spec.
 */
export function LightingSection() {
  const t = useStudioText();
  const pro = useStudioUiStore((s) => s.mode === "pro");
  useCabinDesignStore((s) => s.layoutPlaced);
  const chosen = useCabinDesignStore((s) => s.layout?.lighting ?? null);
  const store = useCabinDesignStore.getState();
  const lighting = store.effectiveLayout().lighting ?? null;
  const shown = lighting ?? LIGHTING_DEFAULT;
  const { ref, focused } = useStudioFocus<HTMLDivElement>("LIGHTING");

  return (
    <div ref={ref} className={cn("scroll-mt-4 rounded-lg", focused && "ring-2 ring-electric/40 ring-offset-4 ring-offset-card")}>
      <PanelSection
        title={t("light.title")}
        aside={
          chosen && (
            <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => store.setLayout({ lighting: null })}>
              <RotateCcw aria-hidden className="size-3.5" />
              {t("light.reset")}
            </Button>
          )
        }
      >
        <div className="space-y-3 rounded-lg border border-border p-3">
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-muted-foreground">{t("light.temperature")}</span>
            <Segmented
              label={t("light.temperature")}
              value={lighting ? lighting.temperature : null}
              onChange={(temperature) => store.setLighting({ temperature })}
              options={LIGHT_TEMPERATURES.map((temp) => ({
                value: temp,
                label: (
                  <>
                    <span aria-hidden className="size-3 shrink-0 rounded-full border border-border-strong/70" style={{ backgroundColor: DOT[temp] }} />
                    <span>{t(`light.${temp}`)}</span>
                  </>
                ),
                title: `${LIGHT_KELVIN[temp]} K`,
              }))}
            />
            {lighting && (
              <p className="text-[11px] text-muted-foreground">
                <bdi dir="ltr">{LIGHT_KELVIN[lighting.temperature]} K</bdi>
              </p>
            )}
          </div>
          {pro && (
            <div className="space-y-1.5">
              <span className="text-xs font-medium text-muted-foreground">{t("light.brightness")}</span>
              <ValueSlider
                label={t("light.brightness")}
                value={shown.brightness}
                min={BRIGHTNESS_MIN}
                max={BRIGHTNESS_MAX}
                step={5}
                unit="%"
                onMove={(brightness) => store.setLayout({ lighting: { ...shown, brightness } }, { checkpoint: false })}
              />
            </div>
          )}
          <ToggleRow label={t("light.cove")} checked={shown.cove && !!lighting} onChange={(cove) => store.setLighting({ cove })} />
        </div>
      </PanelSection>
    </div>
  );
}
