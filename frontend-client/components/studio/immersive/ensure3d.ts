"use client";

import { getStudio, waitForStudio, type StudioApi } from "@/lib/cabin/three/studio-bridge";
import { useStudioUiStore } from "@/lib/store/studioUi.store";

/**
 * The live 3D studio, switching to the 3D view first when a 2D view is on
 * screen. `restore` puts the previous view back when the caller is done
 * (null when nothing was switched). Resolves `api: null` when 3D never came
 * up (no WebGL).
 */
export async function ensureStudio(timeoutMs = 5000): Promise<{ api: StudioApi | null; restore: () => void }> {
  const live = getStudio();
  if (live) return { api: live, restore: () => {} };
  const ui = useStudioUiStore.getState();
  const previous = ui.view;
  const switched = previous !== "3d" && previous !== "split";
  if (switched) ui.setView("3d");
  const api = await waitForStudio(timeoutMs);
  // Give a freshly mounted scene a moment for its materials to land.
  if (api) await new Promise((r) => setTimeout(r, 600));
  return {
    api,
    restore: () => {
      if (switched && useStudioUiStore.getState().view === "3d") useStudioUiStore.getState().setView(previous);
    },
  };
}
