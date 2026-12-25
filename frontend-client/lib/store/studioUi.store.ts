"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { WallId } from "@/lib/cabin/geometry";

/**
 * How the studio is laid out — which panel is open and which view is shown.
 * Kept apart from the cabin design so that switching panels never lands in the
 * design's undo history or its saved payload.
 */
export type StudioTool =
  | "references"
  | "size"
  | "doors"
  | "walls"
  | "ceiling"
  | "floor"
  | "cop"
  | "accessories"
  | "layout"
  | "compliance"
  | "landing"
  | "engineering";
export type StudioView = "3d" | "plan" | "front" | "side" | "split";
export type StudioMode = "simple" | "pro";
/** A part of the cabin a panel can bring into view (a click on it in 3D does). */
export type StudioFocusTarget = "MIRROR" | "HANDRAIL" | "FEATURE_PANEL" | "LIGHTING" | "COP_DETAILS" | "DOOR_FINISH" | "SKIRTING";

/** Only pro mode offers these. */
const PRO_ONLY_VIEWS: StudioView[] = ["split"];
const PRO_ONLY_TOOLS: StudioTool[] = ["engineering"];

/** The full panel (and its section) behind a part of the cabin. */
export function panelOf(key: string): [StudioTool, StudioFocusTarget | null] {
  if (key.startsWith("WALL:")) return ["walls", null];
  if (key.startsWith("DOOR:")) return ["doors", null];
  if (key === "CEILING") return ["ceiling", null];
  if (key === "FLOOR") return ["floor", null];
  if (key === "COP") return ["cop", null];
  return ["layout", key as StudioFocusTarget];
}

export interface StudioUiState {
  mode: StudioMode;
  tool: StudioTool;
  view: StudioView;
  /** Whether the customer has seen the first-visit tour. */
  onboarded: boolean;
  /**
   * The start screen is skipped for this visit only (a `?tool=` deep link).
   * Never persisted, so the visitor still sees it on a plain next visit.
   */
  startDismissed: boolean;
  /** The next click on a wall (3D or plan) places a door. Never persisted. */
  placingDoor: boolean;
  /** The wall the Walls panel edits; null = all walls (the main finish). Never persisted. */
  selectedWall: WallId | null;
  /** A section the open panel should scroll to and outline; `nonce` re-triggers it. Never persisted. */
  focus: { target: StudioFocusTarget; nonce: number } | null;
  /**
   * The part tapped on the cabin, edited in the quick editor beside it; `x`/`y` are the tap in the canvas
   * (px), when there was one; `index` tells two mirrors or panels apart. Never persisted.
   */
  quick: { key: string; index: number; x: number | null; y: number | null } | null;
  /** A finish picked for one wall covers that wall, or all of them. Per visit. */
  quickScope: "one" | "all";
  /** The edit points on the cabin are shown. */
  dots: boolean;
  /** The customer has edited a part on the cabin once: the hint has done its work. */
  quickSeen: boolean;
  /** Counts the panels asked for (rail, steps, «كل الاختيارات»): the phone's sheet opens on each. Never persisted. */
  panelAsks: number;
  /** Opens the quick editor on a part, and its tool behind it. */
  openQuick: (key: string, opts?: { at?: { x: number; y: number } | null; index?: number }) => void;
  closeQuick: () => void;
  setQuickScope: (scope: "one" | "all") => void;
  setDots: (on: boolean) => void;
  setMode: (m: StudioMode) => void;
  setTool: (t: StudioTool) => void;
  setView: (v: StudioView) => void;
  setOnboarded: (v: boolean) => void;
  setStartDismissed: (v: boolean) => void;
  setPlacingDoor: (v: boolean) => void;
  setSelectedWall: (wall: WallId | null) => void;
  /** Opens `tool` and brings `target` (if any) into view. */
  focusOn: (tool: StudioTool, target?: StudioFocusTarget | null) => void;
}

export const useStudioUiStore = create<StudioUiState>()(
  persist(
    (set) => ({
      mode: "simple",
      tool: "references",
      view: "3d",
      onboarded: false,
      startDismissed: false,
      placingDoor: false,
      selectedWall: null,
      focus: null,
      quick: null,
      quickScope: "one",
      dots: true,
      quickSeen: false,
      panelAsks: 0,
      openQuick: (key, { at = null, index = 0 } = {}) =>
        set((s) => {
          const [tool, target] = panelOf(key);
          return {
            quick: { key, index, x: at?.x ?? null, y: at?.y ?? null },
            quickSeen: true,
            tool,
            placingDoor: false,
            selectedWall: key.startsWith("WALL:") ? (key.slice(5) as WallId) : null,
            focus: target ? { target, nonce: (s.focus?.nonce ?? 0) + 1 } : null,
          };
        }),
      closeQuick: () => set((s) => (s.quick ? { quick: null } : s)),
      setQuickScope: (quickScope) => set({ quickScope }),
      setDots: (dots) => set({ dots }),
      setMode: (mode) =>
        set((s) => ({
          mode,
          // A pending door placement never survives a mode switch.
          placingDoor: false,
          ...(mode === "simple" && PRO_ONLY_VIEWS.includes(s.view)
            ? { view: "3d" as const }
            : {}),
          ...(mode === "simple" && PRO_ONLY_TOOLS.includes(s.tool)
            ? { tool: "references" as const }
            : {}),
        })),
      // Leaving the doors tool drops a pending "place a door" click.
      setTool: (tool) => set((s) => ({ tool, quick: null, panelAsks: s.panelAsks + 1, placingDoor: tool === "doors" && s.placingDoor })),
      setView: (view) => set({ view, quick: null }),
      setOnboarded: (onboarded) => set({ onboarded }),
      setStartDismissed: (startDismissed) => set({ startDismissed }),
      setPlacingDoor: (placingDoor) => set({ placingDoor }),
      setSelectedWall: (selectedWall) => set({ selectedWall }),
      focusOn: (tool, target = null) =>
        set((s) => ({
          tool,
          quick: null,
          panelAsks: s.panelAsks + 1,
          placingDoor: tool === "doors" && s.placingDoor,
          focus: target ? { target, nonce: (s.focus?.nonce ?? 0) + 1 } : null,
        })),
    }),
    {
      name: "montra-studio-ui",
      storage: createJSONStorage(() => ({
        getItem: (key) => {
          try {
            return typeof window === "undefined" ? null : localStorage.getItem(key);
          } catch {
            return null;
          }
        },
        setItem: (key, value) => {
          try {
            if (typeof window !== "undefined") localStorage.setItem(key, value);
          } catch {
            /* Storage may be full or disabled. */
          }
        },
        removeItem: (key) => {
          try {
            if (typeof window !== "undefined") localStorage.removeItem(key);
          } catch {
            /* Storage may be disabled. */
          }
        },
      })),
      // The open panel and view are per visit; the mode and tour flag stick.
      partialize: (s) => ({ mode: s.mode, onboarded: s.onboarded, dots: s.dots, quickSeen: s.quickSeen }),
    },
  ),
);
