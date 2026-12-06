"use client";

import { create } from "zustand";

/**
 * Which immersive surface is open (walk-in, photo dialog, AR dialog). Never
 * persisted and kept apart from the design, so none of it lands in undo
 * history or a saved design.
 */
export interface ImmersiveState {
  walkIn: boolean;
  photoOpen: boolean;
  arOpen: boolean;
  setWalkIn: (on: boolean) => void;
  setPhotoOpen: (open: boolean) => void;
  setArOpen: (open: boolean) => void;
  /** Bumped to ask the immersive layer to step inside (the phone toolbar's "More" sheet). */
  walkInRequests: number;
  requestWalkIn: () => void;
}

export const useImmersiveStore = create<ImmersiveState>()((set) => ({
  walkIn: false,
  photoOpen: false,
  arOpen: false,
  setWalkIn: (walkIn) => set({ walkIn }),
  setPhotoOpen: (photoOpen) => set({ photoOpen }),
  setArOpen: (arOpen) => set({ arOpen }),
  walkInRequests: 0,
  requestWalkIn: () => set((s) => ({ walkInRequests: s.walkInRequests + 1 })),
}));
