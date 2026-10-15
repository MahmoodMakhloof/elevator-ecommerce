"use client";

import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { copFitsOn, copRange, COP_WIDTH_MM, defaultCopPlacement } from "@/lib/cabin/geometry";
import { groupForSlot } from "@/lib/cabin/slots";
import { useStudioText } from "@/lib/cabin/studio-i18n";
import { useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import { useStudioUiStore } from "@/lib/store/studioUi.store";
import { OptionSwatchGrid } from "./OptionSwatchGrid";
import {
  OffsetSlider,
  PanelNote,
  PanelSection,
  Segmented,
  ToggleRow,
  WallPicker,
  useLocalizedName,
  useStudioFocus,
} from "./shared";
import { COP_BUTTONS, COP_DISPLAYS } from "@/lib/cabin/layout";
import { cn } from "@/lib/utils";
import { SwatchSkeleton } from "./SwatchSkeleton";

/**
 * The car operating panel: its style (the COP slot's swatches) and, in Pro,
 * where it sits. The factory supplies the panel and cuts its opening from this
 * spot, which the store keeps buildable as doors and size change.
 */
export function CopPanel() {
  const t = useStudioText();
  const nameOf = useLocalizedName();
  const pro = useStudioUiStore((s) => s.mode === "pro");
  const catalog = useCabinDesignStore((s) => s.catalog);
  const loading = useCabinDesignStore((s) => s.catalogLoading);
  const group = groupForSlot(catalog, "COP");

  return (
    <div className="space-y-6">
      <PanelSection title={group ? nameOf(group) : t("cop.style")}>
        {!catalog ? (
          loading ? <SwatchSkeleton count={4} /> : <PanelNote>{t("swatch.loading")}</PanelNote>
        ) : group ? (
          <OptionSwatchGrid group={group} variant={pro ? "compact" : "large"} detail={pro} />
        ) : (
          <PanelNote>{t("swatch.empty")}</PanelNote>
        )}
      </PanelSection>
      {pro && <CopDetailsControls />}
      {pro && <CopPlacementControls />}
    </div>
  );
}

function CopPlacementControls() {
  const t = useStudioText();
  const cop = useCabinDesignStore((s) => s.cop);
  const doors = useCabinDesignStore((s) => s.doors);
  const dimensions = useCabinDesignStore((s) => s.dimensions);
  const setCopWall = useCabinDesignStore((s) => s.setCopWall);
  const moveCop = useCabinDesignStore((s) => s.moveCop);
  const resetCop = useCabinDesignStore((s) => s.resetCop);

  if (!cop) {
    return (
      <PanelSection title={t("cop.placement")}>
        <PanelNote>{t("cop.noDoor")}</PanelNote>
      </PanelSection>
    );
  }

  const range = copRange(cop, doors, dimensions);
  const atDefault = JSON.stringify(cop) === JSON.stringify(defaultCopPlacement(doors, dimensions));

  return (
    <PanelSection
      title={t("cop.placement")}
      aside={
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="h-7 px-2 text-xs"
          disabled={atDefault}
          onClick={resetCop}
        >
          <RotateCcw className="size-3.5" aria-hidden />
          {t("cop.reset")}
        </Button>
      }
    >
      <div className="space-y-3 rounded-lg border border-border p-3">
        <div className="space-y-1.5">
          <span className="text-xs font-medium text-muted-foreground">{t("cop.wall")}</span>
          <WallPicker
            label={t("cop.wall")}
            value={cop.wall}
            onChange={setCopWall}
            fits={(wall) => copFitsOn(wall, doors, dimensions)}
            noRoom={t("cop.noRoom")}
          />
        </div>
        {range && (
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-muted-foreground">{t("cop.position")}</span>
            <OffsetSlider
              label={t("cop.positionOf")}
              value={cop.offsetMm}
              min={range[0]}
              max={range[1] - COP_WIDTH_MM}
              onMove={moveCop}
            />
          </div>
        )}
      </div>
    </PanelSection>
  );
}

/** Pro: the panel's buttons, display and braille — drawn in 3D, built by the factory. */
function CopDetailsControls() {
  const t = useStudioText();
  useCabinDesignStore((s) => s.layout);
  useCabinDesignStore((s) => s.selections);
  const store = useCabinDesignStore.getState();
  const details = store.copDetails();
  const { ref, focused } = useStudioFocus<HTMLDivElement>("COP_DETAILS");
  return (
    <div ref={ref} className={cn("rounded-lg", focused && "ring-2 ring-electric/40 ring-offset-4 ring-offset-card")}>
      <PanelSection title={t("copd.title")}>
        <div className="space-y-3 rounded-lg border border-border p-3">
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-muted-foreground">{t("copd.buttons")}</span>
            <Segmented
              label={t("copd.buttons")}
              value={details.buttons}
              onChange={(buttons) => store.setCopDetails({ buttons })}
              options={COP_BUTTONS.map((b) => ({
                value: b,
                label: (
                  <>
                    <span aria-hidden className={cn("size-3 border-[1.5px] border-current", b === "ROUND" ? "rounded-full" : "rounded-[2px]")} />
                    {t(`copd.${b}`)}
                  </>
                ),
              }))}
            />
          </div>
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-muted-foreground">{t("copd.display")}</span>
            <Segmented
              label={t("copd.display")}
              value={details.display}
              onChange={(display) => store.setCopDetails({ display })}
              options={COP_DISPLAYS.map((d) => ({ value: d, label: t(`copd.${d}`) }))}
            />
          </div>
          <ToggleRow label={t("copd.braille")} checked={details.braille} onChange={(braille) => store.setCopDetails({ braille })} />
        </div>
      </PanelSection>
    </div>
  );
}
