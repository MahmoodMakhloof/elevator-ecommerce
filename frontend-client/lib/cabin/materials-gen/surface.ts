/**
 * Surface detail for the generated materials: a tangent-space normal map and
 * a roughness map to go with each albedo, so light rakes across brushed-steel
 * hairlines, wood grain, stone pores and fabric weave instead of sliding over
 * a flat print.
 *
 * Pure and deterministic (no DOM): the same spec, albedo and base roughness
 * always give the same bytes. Both maps tile seamlessly — every derivative
 * wraps at the edges, like the albedo itself — and share the albedo's UVs, so
 * they keep the material's real-world tile size.
 *
 * Height comes from the albedo's own luminance (the generators bake relief
 * into the colour) plus a little family-specific micro detail; each family
 * decides how deep that relief reads and which way it faces.
 */
import type { Family, Generated, ProceduralSpec } from "./index";
import { normalizeProcedural } from "./index";
import { hash2 } from "./prng";

export interface SurfaceMaps {
  size: number;
  /** size × size RGBA: tangent-space normal, OpenGL convention (+y up), for a flipY texture. */
  normal: Uint8ClampedArray;
  /**
   * size × size RGBA, glTF metal/rough packing: G = absolute roughness, B = 1
   * (full metalness factor), R = 1. Bind it as both roughnessMap and
   * metalnessMap with material.roughness = 1 — exporters then ship it as is.
   */
  roughness: Uint8ClampedArray;
  /** Suggested `material.normalScale` (uniform). */
  normalScale: number;
}

/** How a family's relief reads. */
interface Relief {
  /** Slope multiplier for the height field. */
  depth: number;
  /** Dark areas sit lower (grain, pores, grout) rather than higher. */
  invert: boolean;
  /** Only the derivative across this axis counts: brushed hairlines run along the other one. */
  across?: "x" | "y";
  /** Per-pixel micro relief added to the height (0..1). */
  micro: number;
  /** Box blur radius (px at 512) before differentiation, to soften print noise into relief. */
  blur: number;
  /** Roughness variation: how much darker areas roughen (+) or polish (−). */
  roughByDark: number;
  /** Roughness variation from the micro hash. */
  roughJitter: number;
}

const RELIEF: Record<Family, Relief> = {
  MARBLE: { depth: 0.8, invert: true, micro: 0.25, blur: 1, roughByDark: 0.08, roughJitter: 0.05 },
  GRANITE: { depth: 0.3, invert: false, micro: 0.35, blur: 1, roughByDark: 0.05, roughJitter: 0.1 },
  TRAVERTINE: { depth: 1.0, invert: true, micro: 0.2, blur: 1, roughByDark: 0.28, roughJitter: 0.06 },
  WOOD: { depth: 1.0, invert: true, micro: 0.15, blur: 1, roughByDark: 0.16, roughJitter: 0.04 },
  BRUSHED_METAL: { depth: 0.16, invert: false, micro: 0.2, blur: 0, roughByDark: 0.08, roughJitter: 0.06 },
  PATTERN_METAL: { depth: 1.0, invert: false, micro: 0.05, blur: 1, roughByDark: 0.12, roughJitter: 0.03 },
  SOLID: { depth: 0.6, invert: false, micro: 0.5, blur: 2, roughByDark: 0, roughJitter: 0.04 },
  FABRIC: { depth: 1.2, invert: false, micro: 0.2, blur: 0, roughByDark: 0.04, roughJitter: 0.04 },
  LEATHER: { depth: 1.5, invert: false, micro: 0.1, blur: 1, roughByDark: 0.12, roughJitter: 0.04 },
  GLASS: { depth: 0.4, invert: false, micro: 0.6, blur: 1, roughByDark: 0, roughJitter: 0.02 },
};

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

/** Relative luminance (sRGB-weighted, 0..1) of an RGBA buffer. */
export function luminance(rgba: Uint8ClampedArray, n: number): Float32Array {
  const out = new Float32Array(n * n);
  for (let i = 0, p = 0; i < n * n; i++, p += 4)
    out[i] = (0.2126 * rgba[p] + 0.7152 * rgba[p + 1] + 0.0722 * rgba[p + 2]) / 255;
  return out;
}

/** Separable box blur with wrap-around (keeps the field seamless). */
export function wrapBlur(field: Float32Array, n: number, radius: number): Float32Array {
  if (radius < 1) return field;
  const r = Math.round(radius);
  const tmp = new Float32Array(n * n);
  const out = new Float32Array(n * n);
  const k = 1 / (2 * r + 1);
  for (let y = 0; y < n; y++) {
    const row = y * n;
    for (let x = 0; x < n; x++) {
      let s = 0;
      for (let d = -r; d <= r; d++) s += field[row + ((x + d + n) % n)];
      tmp[row + x] = s * k;
    }
  }
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      let s = 0;
      for (let d = -r; d <= r; d++) s += tmp[((y + d + n) % n) * n + x];
      out[y * n + x] = s * k;
    }
  return out;
}

/**
 * A tangent-space normal map from a height field (central differences,
 * wrapped). Image rows run down the texture while v runs up (flipY), so the
 * y slope changes sign. `across` keeps only one axis's slope.
 */
export function normalFromHeight(
  height: Float32Array,
  n: number,
  depth: number,
  across?: "x" | "y",
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(n * n * 4);
  // Slopes per texel shrink as the texture grows; keep the look size-independent.
  const k = depth * (n / 512) * 4;
  for (let y = 0; y < n; y++) {
    const up = ((y - 1 + n) % n) * n;
    const down = ((y + 1) % n) * n;
    const row = y * n;
    for (let x = 0; x < n; x++) {
      const left = (x - 1 + n) % n;
      const right = (x + 1) % n;
      let dx = (height[row + right] - height[row + left]) * 0.5 * k;
      let dy = (height[down + x] - height[up + x]) * 0.5 * k;
      if (across === "y") dx = 0;
      if (across === "x") dy = 0;
      // n = normalize(-dh/du, -dh/dv, 1); dh/dv = -dh/dy(image).
      const nx = -dx;
      const ny = dy;
      const inv = 1 / Math.hypot(nx, ny, 1);
      const p = (row + x) * 4;
      out[p] = Math.round((nx * inv * 0.5 + 0.5) * 255);
      out[p + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255);
      out[p + 2] = Math.round((inv * 0.5 + 0.5) * 255);
      out[p + 3] = 255;
    }
  }
  return out;
}

/**
 * Normal + roughness maps for a generated material. `baseRoughness` is the
 * roughness the material renders at on average (the generator's own, or a
 * per-use override such as a polished handrail).
 */
export function surfaceMaps(spec: ProceduralSpec, generated: Generated, baseRoughness: number): SurfaceMaps {
  const normal = normalizeProcedural(spec);
  const family: Family = normal?.family ?? "SOLID";
  const params = (normal?.params ?? {}) as Record<string, unknown>;
  const seed = (normal?.seed ?? 1) >>> 0;
  const n = generated.size;
  const relief = { ...RELIEF[family] };
  let across: "x" | "y" | undefined;

  if (family === "BRUSHED_METAL") {
    // Hairlines run along the brush: horizontal brushing varies down the rows.
    across = params.direction === "v" ? "x" : "y";
    const strength = typeof params.strength === "number" ? params.strength : 0.6;
    relief.depth *= 0.4 + strength;
    if (params.mirror === true) {
      relief.depth = 0.02;
      relief.micro = 0.05;
      relief.roughJitter = 0.01;
      relief.roughByDark = 0;
    }
  } else if (family === "SOLID") {
    const sheen = params.sheen;
    relief.depth = sheen === "matte" ? 0.9 : sheen === "gloss" ? 0.25 : 0.55;
  } else if (family === "GLASS" && params.frosted !== true) {
    relief.depth = 0.05;
    relief.micro = 0.1;
  }
  return mapsFromAlbedo(generated.albedo, n, baseRoughness, relief, seed, across);
}

/**
 * Maps for a photographic texture (an uploaded or stock finish), by its
 * finish keyword: metal reads as brushed hairlines, wood as grain, stone as
 * polished micro-relief, anything else as a fine satin.
 */
export function imageSurfaceMaps(rgba: Uint8ClampedArray, n: number, finish: string, baseRoughness: number): SurfaceMaps {
  const key = finish.toUpperCase();
  const family: Family = /METAL|STEEL/.test(key)
    ? "BRUSHED_METAL"
    : /WOOD/.test(key)
      ? "WOOD"
      : /STONE|MARBLE|GRANITE/.test(key)
        ? "MARBLE"
        : /FABRIC|LEATHER/.test(key)
          ? "LEATHER"
          : "SOLID";
  const relief = { ...RELIEF[family], depth: RELIEF[family].depth * 0.6 };
  // A photo's brush direction is unknown: let both slopes through, gently.
  return mapsFromAlbedo(rgba, n, baseRoughness, relief, 7, undefined);
}

function mapsFromAlbedo(
  albedo: Uint8ClampedArray,
  n: number,
  baseRoughness: number,
  relief: Relief,
  seed: number,
  across: "x" | "y" | undefined,
): SurfaceMaps {
  const lum = luminance(albedo, n);
  // Normalise contrast: a pale marble and a dark granite get comparable relief.
  let lo = 1, hi = 0, sum = 0;
  for (let i = 0; i < lum.length; i++) {
    const v = lum[i];
    if (v < lo) lo = v;
    if (v > hi) hi = v;
    sum += v;
  }
  const mean = sum / lum.length;
  const span = Math.max(0.04, hi - lo);
  const height = new Float32Array(n * n);
  const micro = new Float32Array(n * n);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      const m = hash2(x, y, seed ^ 0x5bd1e995);
      micro[i] = m;
      const tone = (lum[i] - mean) / span;
      const h = relief.invert ? -tone : tone;
      height[i] = h * (1 - relief.micro) + (m - 0.5) * relief.micro * 0.35;
    }
  const blurred = wrapBlur(height, n, relief.blur * (n / 512));
  const normalMap = normalFromHeight(blurred, n, relief.depth, across);

  const rough = new Uint8ClampedArray(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    const darkness = (mean - lum[i]) / span; // +ve where darker than average
    const r = clamp01(baseRoughness + darkness * relief.roughByDark + (micro[i] - 0.5) * relief.roughJitter);
    const p = i * 4;
    rough[p] = 255;
    rough[p + 1] = Math.round(r * 255);
    rough[p + 2] = 255;
    rough[p + 3] = 255;
  }
  return { size: n, normal: normalMap, roughness: rough, normalScale: 1 };
}
