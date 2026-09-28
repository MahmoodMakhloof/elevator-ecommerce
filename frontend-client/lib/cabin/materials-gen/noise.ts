import { hash2, mulberry32 } from "./prng";

/**
 * Periodic (tileable) noise. Every function here takes explicit integer
 * periods, and the lattice is wrapped modulo those periods before hashing, so
 * a texture sampled over the unit square with integer frequencies repeats
 * exactly at u = 0/1 and v = 0/1 — the property that makes cabin walls and
 * floors tile without seams.
 */

export interface Noise {
  /** Gradient noise in roughly [-1, 1] with period (px, py) in lattice units (1..256). */
  noise(x: number, y: number, px: number, py: number): number;
  /**
   * Fractal sum over the unit square: octave k samples at frequency
   * (fx·2^k, fy·2^k). Integer fx/fy keep it periodic in u and v with period 1.
   */
  fbm(u: number, v: number, fx: number, fy: number, octaves: number, gain?: number): number;
}

const MAX_PERIOD = 256;

export function createNoise(seed: number): Noise {
  const rand = mulberry32(seed);
  const perm = new Uint8Array(256);
  for (let i = 0; i < 256; i++) perm[i] = i;
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const t = perm[i];
    perm[i] = perm[j];
    perm[j] = t;
  }
  const gx = new Float64Array(256);
  const gy = new Float64Array(256);
  for (let i = 0; i < 256; i++) {
    const a = rand() * Math.PI * 2;
    gx[i] = Math.cos(a);
    gy[i] = Math.sin(a);
  }

  function noise(x: number, y: number, px: number, py: number): number {
    const fx = Math.floor(x);
    const fy = Math.floor(y);
    const xf = x - fx;
    const yf = y - fy;
    let x0 = fx % px;
    if (x0 < 0) x0 += px;
    let y0 = fy % py;
    if (y0 < 0) y0 += py;
    const x1 = x0 + 1 === px ? 0 : x0 + 1;
    const y1 = y0 + 1 === py ? 0 : y0 + 1;
    const r0 = perm[x0 & 255];
    const r1 = perm[x1 & 255];
    const h00 = perm[(r0 + y0) & 255];
    const h10 = perm[(r1 + y0) & 255];
    const h01 = perm[(r0 + y1) & 255];
    const h11 = perm[(r1 + y1) & 255];
    const n00 = gx[h00] * xf + gy[h00] * yf;
    const n10 = gx[h10] * (xf - 1) + gy[h10] * yf;
    const n01 = gx[h01] * xf + gy[h01] * (yf - 1);
    const n11 = gx[h11] * (xf - 1) + gy[h11] * (yf - 1);
    const sx = xf * xf * xf * (xf * (xf * 6 - 15) + 10);
    const sy = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
    const a = n00 + sx * (n10 - n00);
    const b = n01 + sx * (n11 - n01);
    return (a + sy * (b - a)) * 1.41421356;
  }

  function fbm(u: number, v: number, fx: number, fy: number, octaves: number, gain = 0.5): number {
    let sum = 0;
    let amp = 1;
    let norm = 0;
    let mx = fx;
    let my = fy;
    for (let k = 0; k < octaves; k++) {
      const px = mx > MAX_PERIOD ? MAX_PERIOD : mx;
      const py = my > MAX_PERIOD ? MAX_PERIOD : my;
      sum += amp * noise(u * px, v * py, px, py);
      norm += amp;
      amp *= gain;
      mx *= 2;
      my *= 2;
    }
    return sum / norm;
  }

  return { noise, fbm };
}

/** Result slot for {@link Cells.eval}; reused to avoid per-pixel allocation. */
export interface CellHit {
  /** Distance to the nearest feature point, in cell units. */
  f1: number;
  /** Distance to the second nearest feature point, in cell units. */
  f2: number;
  /** A stable id of the nearest cell (wrapped), for per-cell randomness. */
  id: number;
}

export interface Cells {
  readonly count: number;
  eval(u: number, v: number, out: CellHit): CellHit;
}

/**
 * Periodic Worley (cellular) noise over the unit square with `count × count`
 * cells, one jittered feature point per cell. Used for stone grains, terrazzo
 * chips, leather creases and sparkle flecks.
 */
export function createCells(seed: number, count: number, jitter = 0.9): Cells {
  const n = Math.max(1, Math.min(512, Math.round(count)));
  const px = new Float64Array(n * n);
  const py = new Float64Array(n * n);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      px[j * n + i] = 0.5 + (hash2(i, j, seed) - 0.5) * jitter;
      py[j * n + i] = 0.5 + (hash2(i, j, seed ^ 0x5bd1e995) - 0.5) * jitter;
    }
  }
  return {
    count: n,
    eval(u: number, v: number, out: CellHit): CellHit {
      const x = u * n;
      const y = v * n;
      const cx = Math.floor(x);
      const cy = Math.floor(y);
      let f1 = 1e9;
      let f2 = 1e9;
      let id = 0;
      for (let dy = -1; dy <= 1; dy++) {
        let jy = (cy + dy) % n;
        if (jy < 0) jy += n;
        for (let dx = -1; dx <= 1; dx++) {
          let ix = (cx + dx) % n;
          if (ix < 0) ix += n;
          const k = jy * n + ix;
          const ddx = cx + dx + px[k] - x;
          const ddy = cy + dy + py[k] - y;
          const d = ddx * ddx + ddy * ddy;
          if (d < f1) {
            f2 = f1;
            f1 = d;
            id = k;
          } else if (d < f2) {
            f2 = d;
          }
        }
      }
      out.f1 = Math.sqrt(f1);
      out.f2 = Math.sqrt(f2);
      out.id = id;
      return out;
    },
  };
}

/**
 * Samples `fn` on a coarse `res × res` grid over the unit square. Low-frequency
 * layers (domain warps, colour clouds) are evaluated once here and read back
 * with {@link sampleField}, which keeps 512² generation fast.
 */
export function coarseField(res: number, fn: (u: number, v: number) => number): Float32Array {
  const f = new Float32Array(res * res);
  for (let y = 0; y < res; y++) {
    for (let x = 0; x < res; x++) f[y * res + x] = fn(x / res, y / res);
  }
  return f;
}

/** Bilinear, wrapping read of a {@link coarseField} at (u, v) in [0, 1). */
export function sampleField(f: Float32Array, res: number, u: number, v: number): number {
  const x = u * res;
  const y = v * res;
  let x0 = Math.floor(x);
  let y0 = Math.floor(y);
  const tx = x - x0;
  const ty = y - y0;
  x0 %= res;
  if (x0 < 0) x0 += res;
  y0 %= res;
  if (y0 < 0) y0 += res;
  const x1 = x0 + 1 === res ? 0 : x0 + 1;
  const y1 = y0 + 1 === res ? 0 : y0 + 1;
  const a = f[y0 * res + x0];
  const b = f[y0 * res + x1];
  const c = f[y1 * res + x0];
  const d = f[y1 * res + x1];
  const top = a + (b - a) * tx;
  return top + (c + (d - c) * tx - top) * ty;
}
