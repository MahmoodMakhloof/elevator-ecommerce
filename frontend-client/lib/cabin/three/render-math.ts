/**
 * Sizes and sampling plans for the high-quality render paths (photo mode,
 * thumbnails, the mirror). Pure numbers, unit-tested.
 */

export type PhotoSize = "2x" | "4k";
export type PhotoAngle = "current" | "inside" | "entrance" | "corner";

export const PHOTO_SIZES: PhotoSize[] = ["2x", "4k"];
export const PHOTO_ANGLES: PhotoAngle[] = ["current", "inside", "entrance", "corner"];

/** The largest side a photo may have (GPU limits on phones, PNG size). */
export const MAX_PHOTO_SIDE = 4096;

/**
 * Output pixels for a photo. "4k" is 3840 × 2160 (UHD), turned upright when
 * the view on screen is portrait; "2x" doubles the view's CSS size, capped.
 */
export function photoSize(choice: PhotoSize, view: { width: number; height: number }): { width: number; height: number } {
  const w = Math.max(1, view.width);
  const h = Math.max(1, view.height);
  if (choice === "4k") return w >= h ? { width: 3840, height: 2160 } : { width: 2160, height: 3840 };
  const scale = Math.min(2, MAX_PHOTO_SIDE / Math.max(w, h));
  return { width: Math.round(w * scale), height: Math.round(h * scale) };
}

export interface Tile {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Splits a W × H image into tiles of at most `max` px a side, row by row, covering it exactly. */
export function tilePlan(width: number, height: number, max: number): Tile[] {
  const cols = Math.max(1, Math.ceil(width / max));
  const rows = Math.max(1, Math.ceil(height / max));
  const tiles: Tile[] = [];
  for (let r = 0; r < rows; r++) {
    const y = Math.round((r * height) / rows);
    const y2 = Math.round(((r + 1) * height) / rows);
    for (let c = 0; c < cols; c++) {
      const x = Math.round((c * width) / cols);
      const x2 = Math.round(((c + 1) * width) / cols);
      tiles.push({ x, y, width: x2 - x, height: y2 - y });
    }
  }
  return tiles;
}

function halton(index: number, base: number): number {
  let f = 1;
  let r = 0;
  let i = index;
  while (i > 0) {
    f /= base;
    r += f * (i % base);
    i = Math.floor(i / base);
  }
  return r;
}

/**
 * Sub-pixel camera offsets for supersampling (Halton 2,3), centred on the
 * pixel: the first sample is the pixel centre, the rest spread evenly in
 * [-0.5, 0.5).
 */
export function jitterOffsets(count: number): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let i = 0; i < count; i++) out.push(i === 0 ? [0, 0] : [halton(i, 2) - 0.5, halton(i, 3) - 0.5]);
  return out;
}

/**
 * The mirror's reflection texture: the drawing buffer's aspect at a fraction
 * of its size — 1024 px on the long side at most on a desktop, 512 on a
 * phone or tablet — never below 128.
 */
export function reflectorTextureSize(drawWidth: number, drawHeight: number, coarse: boolean): { width: number; height: number } {
  const cap = coarse ? 512 : 1024;
  const long = Math.max(1, drawWidth, drawHeight);
  const scale = Math.min(1, cap / long);
  return {
    width: Math.max(128, Math.round(drawWidth * scale)),
    height: Math.max(128, Math.round(drawHeight * scale)),
  };
}
