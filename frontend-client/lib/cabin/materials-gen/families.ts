/**
 * The per-family texture generators behind `generate()`. Each one receives a
 * spec already normalised by `normalizeProcedural` (so every parameter is
 * present, typed and in range), a uint32 seed and a pixel size, and fills an
 * RGBA buffer.
 *
 * Tiling rule: every layer is either periodic noise with integer frequencies
 * over the unit square, a periodic cell grid, or a per-pixel hash — so the
 * texture repeats seamlessly at the edges. Low-frequency layers are sampled on
 * a coarse grid ({@link coarseField}) to keep 512² well under the frame budget.
 */
import type { Family, Generated, MetalTint } from "./index";
import { coarseField, createCells, createNoise, sampleField, type CellHit } from "./noise";
import { hash2, mulberry32, subSeed } from "./prng";

type RGB = [number, number, number];
// Params arrive normalised; the generators read them by key.
type Params = Record<string, never>;
type Generator = (p: Params, seed: number, n: number) => Generated;

const TAU = Math.PI * 2;

function hex(c: string): RGB {
  const v = parseInt(c.slice(1), 16);
  return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
}

function smoothstep(a: number, b: number, x: number): number {
  const t = (x - a) / (b - a);
  const c = t < 0 ? 0 : t > 1 ? 1 : t;
  return c * c * (3 - 2 * c);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function newBuffer(n: number): Uint8ClampedArray {
  return new Uint8ClampedArray(n * n * 4);
}

function put(buf: Uint8ClampedArray, i: number, r: number, g: number, b: number): void {
  buf[i] = r * 255;
  buf[i + 1] = g * 255;
  buf[i + 2] = b * 255;
  buf[i + 3] = 255;
}

/** Coarse grid resolution for low-frequency layers. */
function coarseRes(n: number): number {
  return Math.min(n, 128);
}

/**
 * Bakes relief lighting from a periodic height map: returns a per-pixel light
 * factor (1 = flat) for a light from the top-left. `depth` is in unit-square
 * terms, so the look is the same at every texture size.
 */
function reliefLight(h: Float32Array, n: number, depth: number): Float32Array {
  const out = new Float32Array(n * n);
  const lx = -0.45;
  const ly = -0.55;
  const lz = 0.7;
  const ll = Math.hypot(lx, ly, lz);
  const k = depth * n * 0.5;
  for (let y = 0; y < n; y++) {
    const yu = (y === 0 ? n - 1 : y - 1) * n;
    const yd = (y === n - 1 ? 0 : y + 1) * n;
    for (let x = 0; x < n; x++) {
      const xl = x === 0 ? n - 1 : x - 1;
      const xr = x === n - 1 ? 0 : x + 1;
      const sx = (h[y * n + xr] - h[y * n + xl]) * k;
      const sy = (h[yd + x] - h[yu + x]) * k;
      const inv = 1 / Math.sqrt(sx * sx + sy * sy + 1);
      const lambert = (-sx * lx - sy * ly + lz) * inv / ll;
      const f = lambert / (lz / ll);
      out[y * n + x] = f < 0.35 ? 0.35 : f > 1.6 ? 1.6 : f;
    }
  }
  return out;
}

// ---------------------------------------------------------------- stone

const marble: Generator = (p, seed, n) => {
  const base = hex(p.baseColor);
  const vein = hex(p.veinColor);
  const tint = hex(p.tint);
  const density: number = p.veinDensity;
  const scale: number = p.veinScale;
  const sharp: number = p.veinSharpness;
  const rnd = mulberry32(seed);
  // An integer shear keeps the lattice periodic while letting veins run on a diagonal.
  const shear = [-1, 1, 0, -1, 1][Math.floor(rnd() * 5)];
  const nWarp = createNoise(subSeed(seed, 1));
  const nVein = createNoise(subSeed(seed, 2));
  const nFine = createNoise(subSeed(seed, 3));
  const nCloud = createNoise(subSeed(seed, 4));
  const nFade = createNoise(subSeed(seed, 5));
  const res = coarseRes(n);
  const warpX = coarseField(res, (u, v) => nWarp.fbm(u, v, 2, 2, 4));
  const warpY = coarseField(res, (u, v) => nWarp.fbm(u + 0.5, v + 0.25, 2, 2, 4));
  const cloud = coarseField(res, (u, v) => nCloud.fbm(u, v, 2, 2, 5, 0.55));
  const fadeMain = coarseField(res, (u, v) => nFade.fbm(u, v, 2, 2, 3));
  const fadeFine = coarseField(res, (u, v) => nFade.fbm(u + 0.5, v + 0.5, 3, 3, 3));

  const f = Math.max(1, Math.round(1.5 * scale));
  const width = lerp(0.03, 0.1, density) * lerp(1.5, 0.55, sharp);
  const fadeLo = 0.15 - density * 0.6;
  const buf = newBuffer(n);
  for (let y = 0; y < n; y++) {
    const v = y / n;
    for (let x = 0; x < n; x++) {
      const u = x / n;
      const wu = u + sampleField(warpX, res, u, v) * 0.22;
      const wv = v + sampleField(warpY, res, u, v) * 0.22;
      const su = wu + shear * wv;
      const ridge = 1 - Math.abs(nVein.fbm(su, wv, f, f * 2, 6, 0.55));
      const core = smoothstep(1 - width, 1 - width * 0.15, ridge);
      const halo = smoothstep(1 - width * 5, 1, ridge);
      const fm = smoothstep(fadeLo, fadeLo + 0.5, sampleField(fadeMain, res, u, v));
      const ridgeF = 1 - Math.abs(nFine.fbm(su, wv, f * 3, f * 5, 5, 0.5));
      const ff = smoothstep(0, 0.45, sampleField(fadeFine, res, u, v));
      const fine = smoothstep(1 - width * 0.45, 1, ridgeF) * ff * (0.25 + 0.5 * density);
      let amt = core * fm;
      const h = halo * halo * 0.3 * fm;
      if (h > amt) amt = h;
      if (fine > amt) amt = fine;
      const ct = smoothstep(-0.5, 0.6, sampleField(cloud, res, u, v)) * 0.6;
      const g = 1 + (hash2(x, y, seed) - 0.5) * 0.014;
      const r = lerp(lerp(base[0], tint[0], ct), vein[0], amt) * g;
      const gg = lerp(lerp(base[1], tint[1], ct), vein[1], amt) * g;
      const b = lerp(lerp(base[2], tint[2], ct), vein[2], amt) * g;
      put(buf, (y * n + x) * 4, r, gg, b);
    }
  }
  return { size: n, albedo: buf, roughness: 0.16, metalness: 0 };
};

const granite: Generator = (p, seed, n) => {
  const base = hex(p.baseColor);
  const specks = (p.speckleColors as unknown as string[]).map(hex);
  const density: number = p.speckleDensity;
  const size: number = p.speckleSize;
  const sparkle: number = p.sparkle;
  const terrazzo = size > 0.55;
  const count = Math.round(lerp(120, 9, Math.pow(size, 0.8)));
  const cellsA = createCells(subSeed(seed, 1), count);
  const cellsB = createCells(subSeed(seed, 2), Math.round(count * 2.3));
  const sparks = createCells(subSeed(seed, 3), 96);
  const nMottle = createNoise(subSeed(seed, 4));
  const res = coarseRes(n);
  const mottle = coarseField(res, (u, v) => nMottle.fbm(u, v, 3, 3, 4));
  const gapA = terrazzo ? lerp(0.34, 0.07, density) : 0;
  const gapB = terrazzo ? 0.42 : 0;
  const hitA: CellHit = { f1: 0, f2: 0, id: 0 };
  const hitB: CellHit = { f1: 0, f2: 0, id: 0 };
  const hitS: CellHit = { f1: 0, f2: 0, id: 0 };
  const out: RGB = [0, 0, 0];

  /** The colour of one grain/chip: a speckle colour or a jittered base. */
  function grain(id: number, salt: number, chipBias: number): RGB {
    const r = hash2(id, salt, seed);
    const j = 1 + (hash2(id, salt + 1, seed) - 0.5) * 0.24;
    if (r < Math.min(1, density * 0.85 + chipBias)) {
      const c = specks[Math.floor(hash2(id, salt + 2, seed) * specks.length)];
      out[0] = c[0] * j;
      out[1] = c[1] * j;
      out[2] = c[2] * j;
    } else {
      const warm = (hash2(id, salt + 3, seed) - 0.5) * 0.05;
      out[0] = base[0] * j + warm;
      out[1] = base[1] * j;
      out[2] = base[2] * j - warm;
    }
    return out;
  }

  const buf = newBuffer(n);
  for (let y = 0; y < n; y++) {
    const v = y / n;
    for (let x = 0; x < n; x++) {
      const u = x / n;
      const m = 1 + sampleField(mottle, res, u, v) * 0.1;
      cellsA.eval(u, v, hitA);
      cellsB.eval(u, v, hitB);
      let r: number;
      let g: number;
      let b: number;
      if (terrazzo) {
        const fleck = 1 + (hash2(x, y, seed) - 0.5) * 0.06;
        r = base[0] * fleck;
        g = base[1] * fleck;
        b = base[2] * fleck;
        const edgeA = hitA.f2 - hitA.f1;
        if (edgeA > gapA) {
          const c = grain(hitA.id, 11, 0.35);
          const t = smoothstep(gapA, gapA + 0.03, edgeA);
          r = lerp(r, c[0], t);
          g = lerp(g, c[1], t);
          b = lerp(b, c[2], t);
        } else if (hitB.f2 - hitB.f1 > gapB && hash2(hitB.id, 5, seed) < 0.5) {
          const c = grain(hitB.id, 21, 0.35);
          r = c[0];
          g = c[1];
          b = c[2];
        }
      } else {
        let c = grain(hitA.id, 11, 0);
        if (hash2(hitB.id, 5, seed) < 0.45) c = grain(hitB.id, 21, 0);
        const edge = 0.86 + 0.14 * smoothstep(0, 0.09, Math.min(hitA.f2 - hitA.f1, (hitB.f2 - hitB.f1) * 1.5));
        r = c[0] * edge;
        g = c[1] * edge;
        b = c[2] * edge;
      }
      r *= m;
      g *= m;
      b *= m;
      if (sparkle > 0) {
        sparks.eval(u, v, hitS);
        if (hash2(hitS.id, 9, seed) < sparkle * 0.7) {
          const radius = 0.07 + hash2(hitS.id, 10, seed) * 0.13;
          if (hitS.f1 < radius) {
            const t = 1 - (hitS.f1 / radius) * (hitS.f1 / radius);
            const goldish = hash2(hitS.id, 12, seed);
            r = lerp(r, 1, t * 0.9);
            g = lerp(g, 0.9 + goldish * 0.08, t * 0.9);
            b = lerp(b, 0.7 + goldish * 0.25, t * 0.9);
          }
        }
      }
      put(buf, (y * n + x) * 4, r, g, b);
    }
  }
  return { size: n, albedo: buf, roughness: terrazzo ? 0.3 : 0.2, metalness: 0 };
};

const travertine: Generator = (p, seed, n) => {
  const base = hex(p.baseColor);
  const band = hex(p.bandColor);
  const scale: number = p.bandScale;
  const pores: number = p.poreDensity;
  const fb = Math.max(1, Math.round(9 * scale));
  const nWarp = createNoise(subSeed(seed, 1));
  const nBand = createNoise(subSeed(seed, 2));
  const nStreak = createNoise(subSeed(seed, 3));
  const nPore = createNoise(subSeed(seed, 4));
  const pits = createCells(subSeed(seed, 5), 220);
  const res = coarseRes(n);
  const warp = coarseField(res, (u, v) => nWarp.fbm(u, v, 2, 3, 4));
  const thr = lerp(0.62, 0.3, pores);
  const hit: CellHit = { f1: 0, f2: 0, id: 0 };
  const buf = newBuffer(n);
  for (let y = 0; y < n; y++) {
    const v = y / n;
    for (let x = 0; x < n; x++) {
      const u = x / n;
      const wv = v + sampleField(warp, res, u, v) * 0.035;
      const t = smoothstep(-0.55, 0.55, nBand.fbm(u, wv, 1, fb, 5, 0.6));
      const streak = 1 + nStreak.fbm(u, wv, 2, Math.min(256, fb * 8), 3) * 0.07;
      const grainJ = 1 + (hash2(x, y, seed) - 0.5) * 0.03;
      let r = lerp(base[0], band[0], t) * streak * grainJ;
      let g = lerp(base[1], band[1], t) * streak * grainJ;
      let b = lerp(base[2], band[2], t) * streak * grainJ;
      // Elongated voids along the bedding plane.
      const pn = nPore.fbm(u, wv, 12, 80, 2, 0.45);
      let pore = smoothstep(thr, thr + 0.09, pn);
      pits.eval(u, wv, hit);
      if (hash2(hit.id, 3, seed) < pores * 0.5) {
        const pr = 0.06 + hash2(hit.id, 4, seed) * 0.1;
        const pit = 1 - smoothstep(pr * 0.6, pr, hit.f1);
        if (pit > pore) pore = pit;
      }
      if (pore > 0) {
        const k = pore * 0.8;
        r = lerp(r, band[0] * 0.52, k);
        g = lerp(g, band[1] * 0.48, k);
        b = lerp(b, band[2] * 0.42, k);
      }
      put(buf, (y * n + x) * 4, r, g, b);
    }
  }
  return { size: n, albedo: buf, roughness: 0.55, metalness: 0 };
};

// ---------------------------------------------------------------- wood

const wood: Generator = (p, seed, n) => {
  const base = hex(p.baseColor);
  const grainC = hex(p.grainColor);
  const freq: number = p.grainFrequency;
  const cathedral: number = p.ringWarp;
  const plankW: number = p.plankWidth;
  const planks = plankW > 0 ? Math.max(2, Math.round(1 / plankW)) : 1;
  // A continuous veneer shows two book-matched flitches per tile; planks one each.
  const flitches = planks > 1 ? planks : 2;
  const ringDensity = 150 * freq;
  const rnd = mulberry32(seed);
  const pith = rnd();
  const phase = rnd();
  const nSpace = createNoise(subSeed(seed, 1));
  const nWob = createNoise(subSeed(seed, 2));
  const nTone = createNoise(subSeed(seed, 3));
  const nPore = createNoise(subSeed(seed, 4));
  const res = coarseRes(n);
  // A gentle lateral wobble of the whole figure.
  const wobble = coarseField(res, (u, v) => nWob.fbm(u, v, 3, 4, 3));
  // Colour streaks run along the grain: many across, few along.
  const tone = coarseField(res, (u, v) => nTone.fbm(u, v, 12, 1, 4, 0.6) * 0.7 + nTone.fbm(u + 0.5, v, 3, 1, 2) * 0.3);
  // The cut plane's depth below the pith. Where it rises towards the pith the
  // rings open into cathedral arches; a deep plane gives straight grain.
  const d0 = lerp(0.3, 0.035, cathedral);
  const dA = lerp(0.02, 0.1, cathedral);
  const buf = newBuffer(n);
  /** Everything about one texel that depends only on where it is (so it wraps). */
  const texel = (x: number, y: number) => {
    // Pixel centres, so a board joint darkens the texel on each side of it,
    // the joint at the tile wrap included.
    const u = (x + 0.5) / n;
    const v = (y + 0.5) / n;
    const fw = u * flitches - pith * (planks > 1 ? 0 : 1);
    const fi = Math.floor(fw);
    const w = fw - fi;
    let vv = v;
    let pTone = 0;
    let edgePx = 2;
    let s: number;
    if (planks > 1) {
      // Each plank is its own board: its own pith offset, length offset and tone.
      const k = ((fi % planks) + planks) % planks;
      s = (w - (0.2 + hash2(k, 3, seed) * 0.6)) / flitches;
      vv = v + hash2(k, 5, seed);
      pTone = (hash2(k, 4, seed) - 0.5) * 0.14;
      edgePx = Math.min(w, 1 - w) * (n / planks);
    } else {
      // Book-matched: the radius is even in s, so the mirror joint at w = 0 is continuous.
      s = (w - 0.5) / flitches;
    }
    const wb = sampleField(wobble, res, u, vv);
    // Asymmetric periodic depth: arches stack one way, like a tapering log.
    const ph = vv + phase + wb * 0.08;
    // A cusp (not a smooth minimum) at the apex gives pointed arches instead of
    // bullseyes; a long rise and a short fall make them all point one way.
    const f = ph - Math.floor(ph);
    const c = f < 0.65 ? Math.sin((Math.PI / 2) * (f / 0.65)) : Math.cos((Math.PI / 2) * ((f - 0.65) / 0.35));
    const d = d0 + dA * c;
    const sw = s + wb * 0.006;
    // Irregular spacing (fast and slow growth years) is a function of the radius
    // alone, so it bunches rings without adding new closed contours.
    const r0 = Math.sqrt(sw * sw + d * d) * ringDensity;
    const r = r0 + nSpace.noise(r0 * 0.22, 0.37, 256, 1) * 1.6;
    return { u, vv, fi, pTone, edgePx, r };
  };
  // Ring radius of the row above, wrapped: the first row compares against the
  // last one, so ring crowding (and so the colour) matches across the seam.
  let rowR = Float64Array.from({ length: n }, (_, x) => texel(x, n - 1).r);
  for (let y = 0; y < n; y++) {
    const row = Array.from({ length: n }, (_, x) => texel(x, y));
    const cur = Float64Array.from(row, (t) => t.r);
    for (let x = 0; x < n; x++) {
      const { u, vv, fi, pTone, edgePx, r } = row[x];
      const t = r - Math.floor(r);
      // Where rings crowd closer than ~3 px, fade them to their average instead of
      // aliasing. Neighbours wrap, so the measure is the same on both sides of a seam.
      const step = Math.max(Math.abs(r - cur[(x + n - 1) % n]), Math.abs(r - rowR[x]));
      const crowd = smoothstep(0.2, 0.45, step);
      // Earlywood stays light, latewood darkens in a narrow band and snaps back.
      const ringK = 0.3 + 0.7 * hash2(Math.floor(r) | 0, 7 + (planks > 1 ? fi : 0), seed);
      const lateBand = smoothstep(0.5, 0.86, t) * (1 - smoothstep(0.9, 1, t));
      const late = lerp(lateBand * ringK, 0.22, crowd);
      const tn = sampleField(tone, res, u, vv);
      // Open pores: short dark dashes running with the grain.
      const pn = nPore.noise(u * 256, vv * 5, 256, 5);
      const pore = smoothstep(0.3, 0.75, pn) * 0.16 + nPore.noise(u * 128, vv * 3, 128, 3) * 0.04;
      const mixT = Math.min(1, Math.max(0, late * 0.85 + 0.12 + tn * 0.35));
      let k = (1 - pore + pTone + tn * 0.06) * (1 + (hash2(x, y, seed) - 0.5) * 0.025);
      if (edgePx < 1) k *= 0.55 + 0.45 * edgePx;
      put(
        buf,
        (y * n + x) * 4,
        lerp(base[0], grainC[0], mixT) * k,
        lerp(base[1], grainC[1], mixT) * k,
        lerp(base[2], grainC[2], mixT) * k,
      );
    }
    rowR = cur;
  }
  return { size: n, albedo: buf, roughness: 0.5, metalness: 0 };
};

// ---------------------------------------------------------------- metal

/** sRGB albedo of each PVD/stainless tint (a metal's albedo is its specular colour). */
export const TINT_RGB: Record<MetalTint, string> = {
  steel: "#c3c6c9",
  gold: "#d8b46a",
  rose: "#d9a58f",
  black: "#3b3c3f",
  bronze: "#a47d56",
};

/**
 * Brush streak luminance at a pixel: long streaks along the brush direction,
 * built from very anisotropic noise plus a per-line hash (the "hairline").
 */
function brushStreaks(seed: number) {
  const nFine = createNoise(subSeed(seed, 21));
  const nMid = createNoise(subSeed(seed, 22));
  return (along: number, across: number, line: number): number =>
    0.1 * nFine.noise(along * 4, across * 256, 4, 256) +
    0.06 * nMid.fbm(along, across, 2, 48, 3) +
    0.08 * (hash2(line, 0, seed) - 0.5);
}

const brushedMetal: Generator = (p, seed, n) => {
  const tint = hex(TINT_RGB[p.tint as MetalTint]);
  const strength: number = p.strength;
  const nSheen = createNoise(subSeed(seed, 1));
  const res = coarseRes(n);
  const sheen = coarseField(res, (u, v) => nSheen.fbm(u, v, 1, 1, 3));
  const buf = newBuffer(n);
  if (p.mirror) {
    for (let y = 0; y < n; y++) {
      const v = y / n;
      for (let x = 0; x < n; x++) {
        const u = x / n;
        // Soft periodic reflection bands so the swatch reads as polished, not flat.
        const w = Math.sin(TAU * (u + v));
        const band = 0.05 * w + 0.06 * Math.pow(Math.max(0, w), 12);
        const k = 1.0 + band + sampleField(sheen, res, u, v) * 0.006 + (hash2(x, y, seed) - 0.5) * 0.004;
        put(buf, (y * n + x) * 4, tint[0] * k, tint[1] * k, tint[2] * k);
      }
    }
    return { size: n, albedo: buf, roughness: 0.05, metalness: 1 };
  }
  const streak = brushStreaks(seed);
  const horizontal = p.direction === "h";
  for (let y = 0; y < n; y++) {
    const v = y / n;
    for (let x = 0; x < n; x++) {
      const u = x / n;
      const s = horizontal ? streak(u, v, y) : streak(v, u, x);
      const k = 1 + strength * s * 1.2 + sampleField(sheen, res, u, v) * 0.035;
      put(buf, (y * n + x) * 4, tint[0] * k, tint[1] * k, tint[2] * k);
    }
  }
  return { size: n, albedo: buf, roughness: 0.22 + 0.18 * strength, metalness: 1 };
};

const patternMetal: Generator = (p, seed, n) => {
  const tint = hex(TINT_RGB[p.tint as MetalTint]);
  const pattern = p.pattern as string;
  const streak = brushStreaks(seed);
  const buf = newBuffer(n);
  const h = new Float32Array(n * n);
  let depth = 0;
  let roughness = 0.38;

  if (pattern === "checker") {
    // Decorative stainless: squares whose brush grain alternates direction.
    const K = 8;
    // Pixel centres: the groove then falls half on each side of every square
    // boundary, including the one at the tile wrap, so the seam matches the rest.
    for (let y = 0; y < n; y++) {
      const v = (y + 0.5) / n;
      for (let x = 0; x < n; x++) {
        const u = (x + 0.5) / n;
        const i = Math.floor(u * K);
        const j = Math.floor(v * K);
        const odd = (i + j) & 1;
        const s = odd ? streak(v, u, x) : streak(u, v, y);
        let k = (odd ? 0.93 : 1.03) + 0.7 * s;
        const eu = Math.min(u * K - i, 1 - (u * K - i)) * (n / K);
        const ev = Math.min(v * K - j, 1 - (v * K - j)) * (n / K);
        if (Math.min(eu, ev) < 1) k *= 0.72;
        put(buf, (y * n + x) * 4, tint[0] * k, tint[1] * k, tint[2] * k);
      }
    }
    return { size: n, albedo: buf, roughness: 0.3, metalness: 1 };
  }

  if (pattern === "diamond") {
    // Tread plate: raised lozenges alternating ±45°.
    const K = 12;
    const L = 0.36;
    const W = 0.085;
    for (let y = 0; y < n; y++) {
      const v = y / n;
      for (let x = 0; x < n; x++) {
        const u = x / n;
        const cu = u * K;
        const cv = v * K;
        const i = Math.floor(cu);
        const j = Math.floor(cv);
        const lu = cu - i - 0.5;
        const lv = cv - j - 0.5;
        const sgn = (i + j) & 1 ? 1 : -1;
        const a = (lu + sgn * lv) * Math.SQRT1_2;
        const b = (lu - sgn * lv) * Math.SQRT1_2;
        const q = (a / L) * (a / L) + (b / W) * (b / W);
        h[y * n + x] = smoothstep(1, 0.35, q);
      }
    }
    depth = 0.018;
    roughness = 0.42;
  } else if (pattern === "linen") {
    const nA = createNoise(subSeed(seed, 1));
    const nB = createNoise(subSeed(seed, 2));
    for (let y = 0; y < n; y++) {
      const v = y / n;
      for (let x = 0; x < n; x++) {
        const u = x / n;
        h[y * n + x] =
          0.5 * nA.fbm(u, v, 6, 128, 2) + 0.5 * nB.fbm(u, v, 128, 6, 2) + 0.25 * nA.noise(u * 64, v * 64, 64, 64);
      }
    }
    depth = 0.0022;
    roughness = 0.4;
  } else {
    // Leather emboss: flat pebbles separated by soft creases.
    const cells = createCells(subSeed(seed, 1), 44);
    const nM = createNoise(subSeed(seed, 2));
    const hit: CellHit = { f1: 0, f2: 0, id: 0 };
    for (let y = 0; y < n; y++) {
      const v = y / n;
      for (let x = 0; x < n; x++) {
        const u = x / n;
        cells.eval(u, v, hit);
        h[y * n + x] = smoothstep(0, 0.22, hit.f2 - hit.f1) * 0.9 + nM.fbm(u, v, 24, 24, 2) * 0.12;
      }
    }
    depth = 0.006;
    roughness = 0.45;
  }

  const light = reliefLight(h, n, depth);
  for (let y = 0; y < n; y++) {
    const v = y / n;
    for (let x = 0; x < n; x++) {
      const u = x / n;
      const i = y * n + x;
      const k = (1 + 0.35 * streak(u, v, y)) * (0.25 + 0.75 * light[i]) * (pattern === "diamond" ? 0.97 + 0.06 * h[i] : 1);
      put(buf, i * 4, tint[0] * k, tint[1] * k, tint[2] * k);
    }
  }
  return { size: n, albedo: buf, roughness, metalness: 1 };
};

// ---------------------------------------------------------------- solids & soft

const solid: Generator = (p, seed, n) => {
  const c = hex(p.color);
  const amount: number = p.noise;
  const nS = createNoise(subSeed(seed, 1));
  const res = coarseRes(n);
  const cloud = coarseField(res, (u, v) => nS.fbm(u, v, 4, 4, 4));
  const buf = newBuffer(n);
  for (let y = 0; y < n; y++) {
    const v = y / n;
    for (let x = 0; x < n; x++) {
      const u = x / n;
      const k = 1 + amount * (0.04 * sampleField(cloud, res, u, v) + 0.024 * (hash2(x, y, seed) - 0.5));
      put(buf, (y * n + x) * 4, c[0] * k, c[1] * k, c[2] * k);
    }
  }
  const roughness = p.sheen === "matte" ? 0.85 : p.sheen === "gloss" ? 0.15 : 0.5;
  return { size: n, albedo: buf, roughness, metalness: 0 };
};

const fabric: Generator = (p, seed, n) => {
  const c = hex(p.color);
  const scale: number = p.scale;
  const T = Math.max(8, Math.min(256, Math.round(56 * scale)));
  const fibreF = Math.min(256, T * 4);
  const nFibre = createNoise(subSeed(seed, 1));
  const nMottle = createNoise(subSeed(seed, 2));
  const res = coarseRes(n);
  const mottle = coarseField(res, (u, v) => nMottle.fbm(u, v, 3, 3, 3));
  const buf = newBuffer(n);
  for (let y = 0; y < n; y++) {
    const v = y / n;
    for (let x = 0; x < n; x++) {
      const u = x / n;
      const cu = u * T;
      const cv = v * T;
      const i = Math.floor(cu);
      const j = Math.floor(cv);
      const fu = cu - i;
      const fv = cv - j;
      const warpOnTop = ((i + j) & 1) === 0;
      const pw = Math.sin(Math.PI * fu);
      const ph = Math.sin(Math.PI * fv);
      let height: number;
      let tone: number;
      let fibre: number;
      if (warpOnTop) {
        height = 0.45 + 0.55 * Math.sqrt(pw) * (0.6 + 0.4 * Math.sqrt(ph));
        tone = hash2(i, 1, seed);
        fibre = nFibre.noise(u * fibreF, v * 16, fibreF, 16);
      } else {
        height = 0.45 + 0.55 * Math.sqrt(ph) * (0.6 + 0.4 * Math.sqrt(pw));
        tone = hash2(j, 2, seed);
        fibre = nFibre.noise(u * 16, v * fibreF, 16, fibreF);
      }
      // Heathered yarn: a few threads read slightly lighter.
      const heather = tone > 0.72 ? 1.07 : tone < 0.12 ? 0.94 : 1;
      const k =
        (0.7 + 0.36 * height) * heather * (1 + fibre * 0.07) * (1 + sampleField(mottle, res, u, v) * 0.05);
      put(buf, (y * n + x) * 4, c[0] * k, c[1] * k, c[2] * k);
    }
  }
  return { size: n, albedo: buf, roughness: 0.95, metalness: 0 };
};

const leather: Generator = (p, seed, n) => {
  const c = hex(p.color);
  const scale: number = p.scale;
  const cells = createCells(subSeed(seed, 1), Math.max(6, Math.round(64 * scale)));
  const nMicro = createNoise(subSeed(seed, 2));
  const nMottle = createNoise(subSeed(seed, 3));
  const res = coarseRes(n);
  const mottle = coarseField(res, (u, v) => nMottle.fbm(u, v, 3, 3, 4));
  const hit: CellHit = { f1: 0, f2: 0, id: 0 };
  const h = new Float32Array(n * n);
  const crease = new Float32Array(n * n);
  for (let y = 0; y < n; y++) {
    const v = y / n;
    for (let x = 0; x < n; x++) {
      const u = x / n;
      cells.eval(u, v, hit);
      const cr = smoothstep(0, 0.2, hit.f2 - hit.f1);
      crease[y * n + x] = cr;
      h[y * n + x] = cr * 0.7 + (1 - hit.f1) * 0.2 + nMicro.fbm(u, v, 40, 40, 2) * 0.1;
    }
  }
  const light = reliefLight(h, n, 0.004);
  const buf = newBuffer(n);
  for (let y = 0; y < n; y++) {
    const v = y / n;
    for (let x = 0; x < n; x++) {
      const u = x / n;
      const i = y * n + x;
      const k =
        (0.8 + 0.2 * crease[i]) * (0.55 + 0.45 * light[i]) * (1 + sampleField(mottle, res, u, v) * 0.08) *
        (1 + (hash2(x, y, seed) - 0.5) * 0.03);
      put(buf, i * 4, c[0] * k, c[1] * k, c[2] * k);
    }
  }
  return { size: n, albedo: buf, roughness: 0.58, metalness: 0 };
};

const glass: Generator = (p, seed, n) => {
  const tint = hex(p.tint);
  const frosted = Boolean(p.frosted);
  const nG = createNoise(subSeed(seed, 1));
  const res = coarseRes(n);
  const cloud = coarseField(res, (u, v) => nG.fbm(u, v, 2, 2, 3));
  const c: RGB = frosted
    ? [lerp(tint[0], 1, 0.35), lerp(tint[1], 1, 0.35), lerp(tint[2], 1, 0.35)]
    : tint;
  const buf = newBuffer(n);
  for (let y = 0; y < n; y++) {
    const v = y / n;
    for (let x = 0; x < n; x++) {
      const u = x / n;
      const k = frosted
        ? 1 + 0.05 * (hash2(x, y, seed) - 0.5) + 0.03 * nG.fbm(u, v, 24, 24, 2) + 0.015 * sampleField(cloud, res, u, v)
        : 1 + 0.025 * sampleField(cloud, res, u, v);
      put(buf, (y * n + x) * 4, c[0] * k, c[1] * k, c[2] * k);
    }
  }
  return { size: n, albedo: buf, roughness: frosted ? 0.55 : 0.06, metalness: 0, transparent: p.opacity as number };
};

export const GENERATORS: Record<Family, Generator> = {
  MARBLE: marble,
  GRANITE: granite,
  TRAVERTINE: travertine,
  WOOD: wood,
  BRUSHED_METAL: brushedMetal,
  PATTERN_METAL: patternMetal,
  SOLID: solid,
  FABRIC: fabric,
  LEATHER: leather,
  GLASS: glass,
};
