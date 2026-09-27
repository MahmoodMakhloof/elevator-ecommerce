"use client";

import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { copFitsOn, copRange, COP_WIDTH_MM, defaultCopPlacement } from "@/lib/cabin/geometry";
import { groupForSlot } from "@/lib/cabin/slots";
import { useStudioText } from "@/lib/cabin/studio-i18n";
import { useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import { useStudioUiStore } from "@/lib/store/studioUi.store";
import { OptionSwatchGrid } from "./OptionSwatchGrid";
import { OffsetSlider, PanelNote, PanelSection, WallPicker, useLocalizedName } from "./shared";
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
