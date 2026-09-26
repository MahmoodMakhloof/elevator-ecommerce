import type { CabinOption } from "./types";
import { appearanceOf } from "./appearance";

/**
 * Catalog photos are swatches; only explicit texture maps are wrapped onto
 * geometry. The heuristics themselves now live in `appearance.ts` (Task 6),
 * which prefers the option's data-driven appearance specs and falls back to
 * this file's old keyword regex — this stays a thin re-export so call sites
 * (Cabin3DView, MaterialPalette) don't change.
 */
export function materialAppearance(option?: CabinOption) {
  return appearanceOf(option);
}
