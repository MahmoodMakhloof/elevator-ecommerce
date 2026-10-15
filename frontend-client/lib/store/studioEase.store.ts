"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { DiffDesign } from "@/lib/cabin/design-diff";
import type { StudioTool } from "./studioUi.store";

/**
 * The studio's guidance and convenience state — never part of the design (so
 * never in its undo history or its saved payload):
 *  - the "Accessible lift" toggle for the compliance checks,
 *  - whether the first-visit tour was seen,
 *  - the tools the customer opened (the "what's next" checklist),
 *  - recently used finishes (the row on top of every finish picker),
 *  - the plan view's measurement overlay,
 *  - a copy of the design as last saved ("compare with saved").
 */
export interface StudioEaseState {
  accessible: boolean;
  tourDone: boolean;
  /** Bumped to (re)start the tour from the shortcuts sheet. Never persisted. */
  tourRun: number;
  visited: StudioTool[];
  recent: string[];
  measure: boolean;
  lastSaved: { id: string; design: DiffDesign; at: number } | null;
  /** Open dialogs (never persisted). */
  paletteOpen: boolean;
  shortcutsOpen: boolean;
  compareOpen: boolean;
  setAccessible: (v: boolean) => void;
  setTourDone: (v: boolean) => void;
  startTour: () => void;
  markVisited: (tool: StudioTool) => void;
  resetVisited: () => void;
  pushRecent: (ids: string[]) => void;
  setMeasure: (v: boolean) => void;
  setLastSaved: (v: StudioEaseState["lastSaved"]) => void;
  setPaletteOpen: (v: boolean) => void;
  setShortcutsOpen: (v: boolean) => void;
  setCompareOpen: (v: boolean) => void;
}

export const RECENT_MAX = 12;

/** Newest first, no duplicates, at most RECENT_MAX. */
export function withRecent(list: string[], ids: string[]): string[] {
  const next = [...ids.filter(Boolean).reverse(), ...list];
  return [...new Set(next)].slice(0, RECENT_MAX);
}

const safeStorage = createJSONStorage(() => ({
  getItem: (key: string) => {
    try {
      return typeof window === "undefined" ? null : localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem: (key: string, value: string) => {
    try {
      if (typeof window !== "undefined") localStorage.setItem(key, value);
    } catch {
      /* Storage may be full or disabled. */
    }
  },
  removeItem: (key: string) => {
    try {
      if (typeof window !== "undefined") localStorage.removeItem(key);
    } catch {
      /* Storage may be disabled. */
    }
  },
}));

export const useStudioEaseStore = create<StudioEaseState>()(
  persist(
    (set) => ({
      accessible: false,
      tourDone: false,
      tourRun: 0,
      visited: [],
      recent: [],
      measure: false,
      lastSaved: null,
      paletteOpen: false,
      shortcutsOpen: false,
      compareOpen: false,
      setAccessible: (accessible) => set({ accessible }),
      setTourDone: (tourDone) => set({ tourDone }),
      startTour: () => set((s) => ({ tourRun: s.tourRun + 1 })),
      markVisited: (tool) => set((s) => (s.visited.includes(tool) ? s : { visited: [...s.visited, tool] })),
      resetVisited: () => set({ visited: [] }),
      pushRecent: (ids) => set((s) => ({ recent: withRecent(s.recent, ids) })),
      setMeasure: (measure) => set({ measure }),
      setLastSaved: (lastSaved) => set({ lastSaved }),
      setPaletteOpen: (paletteOpen) => set({ paletteOpen }),
      setShortcutsOpen: (shortcutsOpen) => set({ shortcutsOpen }),
      setCompareOpen: (compareOpen) => set({ compareOpen }),
    }),
    {
      name: "montra-studio-ease",
      storage: safeStorage,
      partialize: (s) => ({
        accessible: s.accessible,
        tourDone: s.tourDone,
        visited: s.visited,
        recent: s.recent,
        measure: s.measure,
        lastSaved: s.lastSaved,
      }),
    },
  ),
);
