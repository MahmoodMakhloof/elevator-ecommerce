"use client";

import { useStudioText } from "@/lib/cabin/studio-i18n";
import { useCabinDesignStore } from "@/lib/store/cabinDesign.store";
import { ReferenceGrid } from "./ReferenceGrid";
import { undoToast } from "./shared";

/** The References tool: pick a Montra design, with an Undo to go back. */
export function ReferencesPanel() {
  const t = useStudioText();
  const applyModel = useCabinDesignStore((s) => s.applyModel);
  const startFromScratch = useCabinDesignStore((s) => s.startFromScratch);

  return (
    <ReferenceGrid
      onUse={(model, finishesOnly) => {
        applyModel(model, finishesOnly ? { finishesOnly: true } : undefined);
        undoToast(t("refs.applied"), t("action.undo"));
      }}
      onScratch={startFromScratch}
    />
  );
}
