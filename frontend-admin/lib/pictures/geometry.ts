/** Pure picture maths for the studio (spec: __tests__/geometry.test.ts). */

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The box around everything that is not transparent; null when nothing is left. Faint edges and shadows do not count. */
export function contentBox(rgba: ArrayLike<number>, width: number, height: number, minAlpha = 16): Box | null {
  let x0 = width;
  let y0 = height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (rgba[(y * width + x) * 4 + 3] <= minAlpha) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/** Where a box lands in a square so that it fills it but for `margin` (0..0.5) on its long side, centred. */
export function fitBox(box: Pick<Box, "w" | "h">, size: number, margin: number): Box {
  const scale = (size * (1 - 2 * margin)) / Math.max(box.w, box.h);
  const w = box.w * scale;
  const h = box.h * scale;
  return { x: (size - w) / 2, y: (size - h) / 2, w, h };
}

/** True when the corners are still painted: the background was not removed. */
export function hasBackground(rgba: ArrayLike<number>, width: number, height: number): boolean {
  const corners = [0, width - 1, (height - 1) * width, height * width - 1];
  return corners.filter((i) => rgba[i * 4 + 3] > 200).length >= 3;
}

/** Lightness 0..1 of a colour as the eye sees it. */
export const lightness = (r: number, g: number, b: number): number => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;

export interface Ink {
  rgb: [number, number, number];
  alpha: number;
}

const LIGHT: Ink = { rgb: [255, 255, 255], alpha: 0.5 };
const DARK: Ink = { rgb: [10, 40, 96], alpha: 0.38 };

/** The watermark's ink over an area this light: white on dark metal, Montra's navy on light plastic, smooth in between. */
export function inkOver(l: number): Ink {
  const t = Math.min(1, Math.max(0, (l - 0.38) / 0.18));
  const k = t * t * (3 - 2 * t);
  const mix = (a: number, b: number) => a + (b - a) * k;
  return {
    rgb: [mix(LIGHT.rgb[0], DARK.rgb[0]), mix(LIGHT.rgb[1], DARK.rgb[1]), mix(LIGHT.rgb[2], DARK.rgb[2])],
    alpha: mix(LIGHT.alpha, DARK.alpha),
  };
}
