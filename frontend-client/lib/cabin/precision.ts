/**
 * Precise dragging on the plan (design control v2): a plain drag snaps to
 * 10 mm; holding Shift moves the item at a fifth of the pointer's speed, to
 * the millimetre. The drag is measured from an anchor (where the pointer and
 * the item were when the drag — or the Shift mode — started), so grabbing an
 * item off-centre or pressing Shift mid-drag never makes it jump.
 *
 * Pure: no React, no DOM.
 */
export const DRAG_SNAP_MM = 10;
export const FINE_FACTOR = 0.2;

export interface DragAnchor {
  /** The pointer's position along the wall (mm) when the anchor was set. */
  pointerMm: number;
  /** The item's offset (mm) at that moment. */
  offsetMm: number;
  /** Whether the anchor was set for a fine (Shift) drag. */
  fine: boolean;
}

/** Where the dragged item goes for the pointer at `pointerMm`. */
export function dragTarget(anchor: DragAnchor, pointerMm: number, fine: boolean): number {
  const delta = pointerMm - anchor.pointerMm;
  if (fine) return Math.round(anchor.offsetMm + delta * FINE_FACTOR);
  return Math.round((anchor.offsetMm + delta) / DRAG_SNAP_MM) * DRAG_SNAP_MM;
}

/**
 * The anchor to use for this move: the same one while the mode holds, a new
 * one (here, at the item's current offset) when Shift is pressed or released.
 */
export function reanchor(anchor: DragAnchor, pointerMm: number, currentOffsetMm: number, fine: boolean): DragAnchor {
  return anchor.fine === fine ? anchor : { pointerMm, offsetMm: currentOffsetMm, fine };
}
