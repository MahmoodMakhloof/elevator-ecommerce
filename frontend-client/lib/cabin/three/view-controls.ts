"use client";

import { create } from "zustand";

/**
 * The 3D view's camera toggles (outside / inside, see-through walls, exploded
 * parts, reset), published by the studio's Cabin3DView while it is mounted so
 * the phone layout's single canvas toolbar (components/studio/
 * MobileCanvasToolbar.tsx) can drive them. The state itself stays in the
 * view; this only mirrors it. Never persisted.
 */
export interface ViewControls {
  inside: boolean;
  xray: boolean;
  exploded: boolean;
  setInside: (on: boolean) => void;
  toggleXray: () => void;
  toggleExploded: () => void;
  reset: () => void;
}

export const useViewControls = create<{ controls: ViewControls | null }>()(() => ({ controls: null }));

export function publishViewControls(controls: ViewControls | null): void {
  useViewControls.setState({ controls });
}
