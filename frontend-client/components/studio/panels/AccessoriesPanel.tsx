"use client";

import { groupForSlot, unslottedGroups } from "@/lib/cabin/slots";
import { useStudioText } from "@/lib/cabin/studio-i18n";
import type { CabinOptionGroup } from "@/lib/cabin/types";
import { useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import { useStudioUiStore } from "@/lib/store/studioUi.store";
import { OptionSwatchGrid } from "./OptionSwatchGrid";
import { PanelNote, PanelSection, useLocalizedName } from "./shared";
import { SwatchSkeleton } from "./SwatchSkeleton";

const ACCESSORY_SLOTS = ["HANDRAIL", "MIRROR", "LIGHTING"] as const;

/**
 * Handrail, mirror and lighting, then every catalog group no render slot
 * claims — so a group the platform adds later shows up here with no code change.
 */
export function AccessoriesPanel() {
  const t = useStudioText();
  const nameOf = useLocalizedName();
  const pro = useStudioUiStore((s) => s.mode === "pro");
  const catalog = useCabinDesignStore((s) => s.catalog);
  const loading = useCabinDesignStore((s) => s.catalogLoading);

  if (!catalog) return loading ? <SwatchSkeleton /> : <PanelNote>{t("swatch.loading")}</PanelNote>;

  const groups: CabinOptionGroup[] = [
    ...ACCESSORY_SLOTS.map((slot) => groupForSlot(catalog, slot)).filter((g): g is CabinOptionGroup => !!g),
    ...unslottedGroups(catalog).sort((a, b) => a.sortOrder - b.sortOrder),
  ].filter((g) => g.options.length > 0);

  if (!groups.length) return <PanelNote>{t("acc.empty")}</PanelNote>;

  return (
    <div className="space-y-6">
      {groups.map((group) => (
        <PanelSection
          key={group.id}
          title={nameOf(group)}
          aside={
            <span className="text-[11px] text-muted-foreground">
              {group.selectionMode === "MULTI" ? t("swatch.multi") : !group.isRequired ? t("swatch.optional") : null}
            </span>
          }
        >
          <OptionSwatchGrid group={group} variant={pro ? "compact" : "large"} detail={pro} />
        </PanelSection>
      ))}
    </div>
  );
}
