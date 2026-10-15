import { describe, expect, it } from "vitest";
import { generate, type ProceduralSpec } from "./index";
import { imageSurfaceMaps, normalFromHeight, surfaceMaps, wrapBlur } from "./surface";

const SPECS: ProceduralSpec[] = [
  { family: "BRUSHED_METAL", params: { direction: "h" }, seed: 4 },
  { family: "WOOD", params: {}, seed: 2 },
  { family: "MARBLE", params: {}, seed: 7 },
  { family: "TRAVERTINE", params: {}, seed: 3 },
  { family: "FABRIC", params: {}, seed: 5 },
  { family: "LEATHER", params: {}, seed: 6 },
];

/** Decoded normal at a pixel. */
function normalAt(maps: { normal: Uint8ClampedArray; size: number }, x: number, y: number) {
  const p = (y * maps.size + x) * 4;
  return [0, 1, 2].map((k) => (maps.normal[p + k] / 255) * 2 - 1);
}

describe("surface maps", () => {
  it("are deterministic for a spec, size and roughness", () => {
    for (const spec of SPECS) {
      const a = surfaceMaps(spec, generate(spec, 64), 0.4);
      const b = surfaceMaps(spec, generate(spec, 64), 0.4);
      expect(Buffer.from(a.normal).equals(Buffer.from(b.normal))).toBe(true);
      expect(Buffer.from(a.roughness).equals(Buffer.from(b.roughness))).toBe(true);
    }
  });

  it("change with the seed", () => {
    const one = surfaceMaps(SPECS[1], generate(SPECS[1], 64), 0.5);
    const other = { ...SPECS[1], seed: 99 };
    const two = surfaceMaps(other, generate(other, 64), 0.5);
    expect(Buffer.from(one.normal).equals(Buffer.from(two.normal))).toBe(false);
  });

  it("encode unit normals facing out of the surface", () => {
    for (const spec of SPECS) {
      const maps = surfaceMaps(spec, generate(spec, 32), 0.5);
      for (const [x, y] of [[0, 0], [5, 9], [31, 31]]) {
        const [nx, ny, nz] = normalAt(maps, x, y);
        expect(Math.hypot(nx, ny, nz)).toBeCloseTo(1, 1);
        expect(nz).toBeGreaterThan(0.3);
      }
    }
  });

  it("pack roughness in green around the base value, metalness factor in blue", () => {
    const spec = SPECS[2];
    const maps = surfaceMaps(spec, generate(spec, 64), 0.3);
    let sum = 0;
    for (let i = 0; i < 64 * 64; i++) {
      expect(maps.roughness[i * 4 + 2]).toBe(255);
      sum += maps.roughness[i * 4 + 1] / 255;
    }
    expect(sum / (64 * 64)).toBeCloseTo(0.3, 1);
  });

  it("brushed metal only slopes across its hairlines (the anisotropic look)", () => {
    const maps = surfaceMaps(SPECS[0], generate(SPECS[0], 64), 0.3);
    // Horizontal brushing: rows are hairlines, so no slope along x.
    for (let i = 0; i < 64 * 64; i++) expect(maps.normal[i * 4]).toBe(128);
    let tilted = 0;
    for (let i = 0; i < 64 * 64; i++) if (maps.normal[i * 4 + 1] !== 128) tilted++;
    expect(tilted).toBeGreaterThan(64);
  });

  it("tile seamlessly: the derivative wraps across the edge", () => {
    const n = 8;
    const ramp = new Float32Array(n * n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) ramp[y * n + x] = Math.sin((2 * Math.PI * x) / n);
    const map = normalFromHeight(ramp, n, 1);
    // x = 0 and x = n - 1 straddle the seam: their slopes follow the periodic signal.
    const nxAt = (x: number) => map[x * 4] / 255 - 0.5;
    expect(Math.sign(nxAt(0))).toBe(-Math.sign(Math.cos(0)));
    expect(Math.abs(nxAt(0) - nxAt(n - 1))).toBeLessThan(0.2);
  });

  it("box blur keeps the mean and wraps", () => {
    const n = 4;
    const field = new Float32Array(n * n);
    field[0] = 16;
    const out = wrapBlur(field, n, 1);
    expect(out.reduce((a, b) => a + b, 0)).toBeCloseTo(16);
    expect(out[n * n - 1]).toBeGreaterThan(0); // the corner pixel's neighbour across both seams
  });

  it("read photo textures by their finish", () => {
    const n = 16;
    const rgba = new Uint8ClampedArray(n * n * 4).map((_, i) => (i % 4 === 3 ? 255 : (i * 37) % 255));
    const metal = imageSurfaceMaps(rgba, n, "METAL", 0.3);
    const again = imageSurfaceMaps(rgba, n, "METAL", 0.3);
    expect(metal.size).toBe(n);
    expect(Buffer.from(metal.normal).equals(Buffer.from(again.normal))).toBe(true);
  });
});
