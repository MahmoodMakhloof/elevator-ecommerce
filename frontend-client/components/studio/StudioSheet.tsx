"use client";

import { useRef, useState, useSyncExternalStore, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { useStudioText } from "@/lib/cabin/studio-i18n";
import {
  DOUBLE_TAP_MS,
  FULL,
  PEEK,
  SHEET_MIN_PX,
  TAP_SLOP_PX,
  dragHeight,
  settleSnap,
  stepSnap,
  toggleSnap,
  type SheetSnap,
} from "@/lib/studio/sheet-snap";
import { cn } from "@/lib/utils";

/* -------------------------------------------------------------- layout hooks */

/** Below Tailwind's `lg` (64rem): the phone/tablet layout with the editor sheet. */
const COMPACT = "(max-width: 1023.98px)";
function subscribeCompact(cb: () => void) {
  const mq = window.matchMedia(COMPACT);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}
export function useCompactLayout(): boolean {
  return useSyncExternalStore(subscribeCompact, () => window.matchMedia(COMPACT).matches, () => false);
}

function subscribeResize(cb: () => void) {
  window.addEventListener("resize", cb);
  return () => window.removeEventListener("resize", cb);
}
/** The layout viewport's height in px (the WebView's height inside the Montra app). */
export function useViewportHeight(): number {
  return useSyncExternalStore(subscribeResize, () => window.innerHeight, () => 844);
}

/* --------------------------------------------------------------------- sheet */

interface Gesture {
  pointerId: number;
  startY: number;
  startH: number;
  max: number;
  lastY: number;
  lastT: number;
  velocity: number;
  height: number;
  moved: boolean;
}

export interface StudioSheetProps {
  /** Phone layout: false on desktop, where the sheet is `display: contents` and its children are grid cells. */
  compact: boolean;
  snap: SheetSnap;
  onSnap: (snap: SheetSnap) => void;
  /** peek · half · full in px (lib/studio/sheet-snap `snapHeights`). */
  heights: readonly [number, number, number];
  /** The small single status line under the handle (size · area). */
  status?: ReactNode;
  /** The tool tabs (pinned) and the inspector (scrolls inside the sheet). */
  children: ReactNode;
}

/**
 * The phone layout's editor: a bottom sheet over the lower part of the
 * workspace with three snap points (peek, half, full). Drag the handle area
 * up to work on options and down to see the cabin; a flick goes on to the
 * next snap; a double tap (or Enter) on the handle toggles peek ↔ full, and
 * the arrow keys step. The heights settle with a short spring, without one
 * under reduced motion (globals.css also zeroes transitions there).
 *
 * On desktop (`lg`+) the wrapper is `display: contents`: the tool rail and
 * inspector inside it stay the workspace grid's own columns, exactly as before.
 */
export function StudioSheet({ compact, snap, onSnap, heights, status, children }: StudioSheetProps) {
  const t = useStudioText();
  const sheet = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const lastTap = useRef(0);
  const [dragH, setDragH] = useState<number | null>(null);

  const room = () => sheet.current?.parentElement?.clientHeight ?? heights[FULL];

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!compact || (e.pointerType === "mouse" && e.button !== 0)) return;
    // The status chip keeps its own click; only the handle and the bare header drag.
    const button = (e.target as HTMLElement).closest("button");
    if (button && !button.hasAttribute("data-sheet-handle")) return;
    const h = sheet.current?.getBoundingClientRect().height ?? heights[snap];
    gesture.current = {
      pointerId: e.pointerId,
      startY: e.clientY,
      startH: h,
      max: room(),
      lastY: e.clientY,
      lastT: e.timeStamp,
      velocity: 0,
      height: h,
      moved: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const g = gesture.current;
    if (!g || g.pointerId !== e.pointerId) return;
    const dy = e.clientY - g.startY;
    if (!g.moved && Math.abs(dy) < TAP_SLOP_PX) return;
    g.moved = true;
    const dt = Math.max(1, e.timeStamp - g.lastT);
    // Growing (finger moving up) is positive.
    g.velocity = (g.lastY - e.clientY) / dt;
    g.lastY = e.clientY;
    g.lastT = e.timeStamp;
    g.height = dragHeight(g.startH, dy, Math.min(SHEET_MIN_PX, heights[PEEK]), g.max);
    setDragH(g.height);
  };

  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    const g = gesture.current;
    if (!g || g.pointerId !== e.pointerId) return;
    gesture.current = null;
    if (!g.moved) {
      // A tap: two in a row toggle peek ↔ full.
      if (e.timeStamp - lastTap.current < DOUBLE_TAP_MS) {
        lastTap.current = 0;
        onSnap(toggleSnap(snap));
      } else {
        lastTap.current = e.timeStamp;
      }
      return;
    }
    lastTap.current = 0;
    // A finger that stopped before lifting carries no flick.
    const velocity = e.timeStamp - g.lastT > 90 ? 0 : g.velocity;
    const fit = heights.map((h) => Math.min(h, g.max));
    onSnap(settleSnap(g.height, velocity, fit));
    setDragH(null);
  };

  const onPointerCancel = () => {
    gesture.current = null;
    setDragH(null);
  };

  const onHandleKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const next =
      e.key === "ArrowUp"
        ? stepSnap(snap, 1)
        : e.key === "ArrowDown"
          ? stepSnap(snap, -1)
          : e.key === "Home"
            ? PEEK
            : e.key === "End"
              ? FULL
              : null;
    if (next === null) return;
    e.preventDefault();
    onSnap(next);
  };

  return (
    <div
      ref={sheet}
      role={compact ? "region" : undefined}
      aria-label={compact ? t("m.sheet") : undefined}
      data-studio-sheet={compact ? (["peek", "half", "full"] as const)[snap] : undefined}
      data-drag={dragH !== null || undefined}
      style={compact ? { height: dragH ?? heights[snap], maxHeight: "100%" } : undefined}
      className={cn(
        "lg:contents",
        "max-lg:absolute max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-20 max-lg:flex max-lg:flex-col max-lg:overflow-hidden max-lg:rounded-t-sheet max-lg:bg-card max-lg:shadow-3",
        // Settling: a short spring; none while the finger drives it.
        dragH === null &&
          "max-lg:transition-[height] max-lg:duration-300 max-lg:[transition-timing-function:cubic-bezier(.2,1.15,.35,1)] motion-reduce:transition-none",
      )}
    >
      <div
        className="shrink-0 touch-none select-none px-4 pt-1 pb-2 lg:hidden"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
      >
        <button
          type="button"
          data-sheet-handle
          aria-label={t("m.sheetHandle")}
          aria-expanded={snap === FULL}
          onKeyDown={onHandleKey}
          // Keyboard Enter/Space (a click with no pointer detail) toggles; taps are handled above.
          onClick={(e) => {
            if (e.detail === 0) onSnap(toggleSnap(snap));
          }}
          className="relative mx-auto flex h-5 w-16 items-center justify-center rounded-full after:absolute after:-inset-x-4 after:-inset-y-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span aria-hidden className="h-1 w-10 rounded-full bg-border-strong" />
        </button>
        {status}
      </div>
      {children}
    </div>
  );
}
