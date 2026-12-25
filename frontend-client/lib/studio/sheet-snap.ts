/**
 * The phone layout's editor sheet (components/studio/StudioSheet.tsx): three
 * resting heights — peek (only the tool chips: the cabin has the screen, and is
 * edited by tapping it), half (the cabin and a panel share the screen) and full
 * (work on options, the cabin peeks above). Pure functions so the drag maths is testable without a browser.
 */

/** Peek in px: the handle, the size line and the row of tool chips. */
export const PEEK_PX = 132;
/** half · full, as a share of the viewport height. */
export const SHEET_SNAPS = [0.54, 0.88] as const;
export type SheetSnap = 0 | 1 | 2;
export const PEEK: SheetSnap = 0;
export const HALF: SheetSnap = 1;
export const FULL: SheetSnap = 2;

/** A pointer that moved less than this (px) between down and up is a tap, not a drag. */
export const TAP_SLOP_PX = 6;
/** Two taps on the handle within this window (ms) are a double tap. */
export const DOUBLE_TAP_MS = 320;
/** A release faster than this (px/ms) is a flick: it goes on to the next snap in its direction. */
export const FLICK_PX_PER_MS = 0.45;
/** The smallest the sheet may get while dragged (its handle and tabs stay reachable). */
export const SHEET_MIN_PX = 112;

/** The three resting heights in px for a viewport, none taller than the room the sheet has. */
export function snapHeights(viewportPx: number, roomPx: number = viewportPx): [number, number, number] {
  const room = Math.max(0, roomPx);
  const [half, full] = SHEET_SNAPS.map((f) => Math.min(Math.round(f * viewportPx), room));
  return [Math.min(PEEK_PX, half), half, full];
}

/**
 * Where a released drag comes to rest. `height` is the sheet's height at
 * release; `velocity` is px/ms, positive while the sheet grows (finger moving
 * up). A flick goes on to the next snap in its direction; a slow release
 * settles on the nearest one.
 */
export function settleSnap(height: number, velocity: number, heights: readonly number[]): SheetSnap {
  const last = heights.length - 1;
  if (Math.abs(velocity) >= FLICK_PX_PER_MS) {
    if (velocity > 0) {
      const i = heights.findIndex((h) => h > height + 1);
      return (i === -1 ? last : i) as SheetSnap;
    }
    for (let i = last; i >= 0; i--) if (heights[i] < height - 1) return i as SheetSnap;
    return 0;
  }
  let best = 0;
  for (let i = 1; i <= last; i++) if (Math.abs(heights[i] - height) < Math.abs(heights[best] - height)) best = i;
  return best as SheetSnap;
}

/** One snap up (+1) or down (-1), kept in range: the handle's arrow keys. */
export function stepSnap(snap: SheetSnap, dir: 1 | -1): SheetSnap {
  return Math.min(FULL, Math.max(PEEK, snap + dir)) as SheetSnap;
}

/** Double tap / Enter on the handle: full when not there, back to peek from full. */
export function toggleSnap(snap: SheetSnap): SheetSnap {
  return snap === FULL ? PEEK : FULL;
}

/**
 * The sheet's height while dragged: the start height plus the finger's travel
 * (`dy` < 0 is up, so it grows), held between the minimum and the room it has,
 * with a little give past either end instead of a hard stop.
 */
export function dragHeight(start: number, dy: number, min: number, max: number): number {
  const raw = start - dy;
  if (raw > max) return max + (raw - max) * 0.15;
  if (raw < min) return min - (min - raw) * 0.15;
  return raw;
}
