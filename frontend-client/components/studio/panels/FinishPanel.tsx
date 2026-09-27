"use client";

import { groupForSlot } from "@/lib/cabin/slots";
import { useStudioText } from "@/lib/cabin/studio-i18n";
import { useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import { useStudioUiStore } from "@/lib/store/studioUi.store";
import { OptionSwatchGrid } from "./OptionSwatchGrid";
import { PanelNote, PanelSection, useLocalizedName } from "./shared";
import { SwatchSkeleton } from "./SwatchSkeleton";

/** Walls, ceiling or floor: the slot's option group as swatches (Pro adds the spec line). */
export function FinishPanel({ slot }: { slot: "WALL" | "CEILING" | "FLOOR" }) {
  const t = useStudioText();
  const nameOf = useLocalizedName();
  const pro = useStudioUiStore((s) => s.mode === "pro");
  const catalog = useCabinDesignStore((s) => s.catalog);
  const loading = useCabinDesignStore((s) => s.catalogLoading);

  if (!catalog) return loading ? <SwatchSkeleton /> : <PanelNote>{t("swatch.loading")}</PanelNote>;
  const group = groupForSlot(catalog, slot);
  if (!group) return <PanelNote>{t("swatch.empty")}</PanelNote>;

  return (
    <PanelSection title={nameOf(group)} aside={!group.isRequired && <span className="text-[11px] text-muted-foreground">{t("swatch.optional")}</span>}>
      <OptionSwatchGrid group={group} variant={pro ? "compact" : "large"} detail={pro} />
    </PanelSection>
  );
}
