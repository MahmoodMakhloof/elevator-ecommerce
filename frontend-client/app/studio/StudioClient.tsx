"use client";

import { Suspense, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { StudioShell } from "@/components/studio/StudioShell";
import { TOOLS } from "@/components/studio/tools";
import { useStudioUiStore } from "@/lib/store/studioUi.store";

/**
 * `?mode=pro` opens the studio in Pro (and counts as onboarded, so the start
 * screen does not cover it); `?tool=engineering` opens that tool
 * (Pro-only tools only take effect in Pro). A tool deep link is a deliberate
 * choice too (the home page's "Browse ready designs" opens `?tool=references`),
 * so it skips the start screen for this visit (not persisted). Read once, on arrival; both are the
 * user's to change after that.
 */
function ModeFromQuery() {
  const params = useSearchParams();
  const wantsPro = params.get("mode") === "pro";
  const tool = TOOLS.find((x) => x.id === params.get("tool"));
  useEffect(() => {
    const ui = useStudioUiStore.getState();
    if (wantsPro) {
      ui.setMode("pro");
      // A Pro deep link is a deliberate choice: skip the first-visit start screen.
      ui.setOnboarded(true);
    }
    if (tool && (!tool.pro || useStudioUiStore.getState().mode === "pro")) {
      ui.setTool(tool.id);
      // Skip the start screen for this visit only: a deep link is not the
      // visitor finishing the tour, so a plain later visit still offers it.
      ui.setStartDismissed(true);
    }
    // Once, on arrival only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}

export default function StudioClient() {
  return (
    <>
      {/* Only the query reader suspends, so the shell itself still prerenders. */}
      <Suspense fallback={null}>
        <ModeFromQuery />
      </Suspense>
      <StudioShell />
    </>
  );
}
