import { describe, expect, it } from "vitest";
import { FAMILIES, generate, normalizeProcedural, specHash, type Family, type Generated, type ProceduralSpec } from "./index";

/** FNV-1a over the albedo buffer: a cheap "same pixels" fingerprint. */
function bufferHash(g: Generated): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < g.albedo.length; i++) {
    h ^= g.albedo[i];
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16);
}

function luminance(g: Generated, x: number, y: number): number {
  const i = (y * g.size + x) * 4;
  return 0.2126 * g.albedo[i] + 0.7152 * g.albedo[i + 1] + 0.0722 * g.albedo[i + 2];
}

function stdDev(g: Generated): number {
  let sum = 0;
  let sq = 0;
  const n = g.size * g.size;
  for (let y = 0; y < g.size; y++) {
    for (let x = 0; x < g.size; x++) {
      const l = luminance(g, x, y);
      sum += l;
      sq += l * l;
    }
  }
  const mean = sum / n;
  return Math.sqrt(Math.max(0, sq / n - mean * mean));
}

/** Mean absolute RGB difference between column a and column b. */
function columnDiff(g: Generated, a: number, b: number): number {
  let d = 0;
  for (let y = 0; y < g.size; y++) {
    const ia = (y * g.size + a) * 4;
    const ib = (y * g.size + b) * 4;
    for (let c = 0; c < 3; c++) d += Math.abs(g.albedo[ia + c] - g.albedo[ib + c]);
  }
  return d / (g.size * 3);
}

function rowDiff(g: Generated, a: number, b: number): number {
  let d = 0;
  for (let x = 0; x < g.size; x++) {
    const ia = (a * g.size + x) * 4;
    const ib = (b * g.size + x) * 4;
    for (let c = 0; c < 3; c++) d += Math.abs(g.albedo[ia + c] - g.albedo[ib + c]);
  }
  return d / (g.size * 3);
}

/** The typical difference between two neighbouring columns/rows inside the texture. */
function meanNeighbourDiff(g: Generated, axis: "col" | "row"): number {
  let total = 0;
  for (let i = 0; i < g.size - 1; i++) total += axis === "col" ? columnDiff(g, i, i + 1) : rowDiff(g, i, i + 1);
  return total / (g.size - 1);
}

function spec(family: Family, params: Record<string, unknown> = {}, seed = 7): ProceduralSpec {
  const s = normalizeProcedural({ family, params, seed });
  if (!s) throw new Error(`spec for ${family} did not normalise`);
  return s;
}

const VARIANTS: { label: string; spec: ProceduralSpec }[] = [
  ...FAMILIES.map((family) => ({ label: family, spec: spec(family) })),
  { label: "mirror", spec: spec("BRUSHED_METAL", { mirror: true }) },
  { label: "vertical brush", spec: spec("BRUSHED_METAL", { direction: "v", tint: "gold" }) },
  { label: "diamond plate", spec: spec("PATTERN_METAL", { pattern: "diamond" }) },
  { label: "linen", spec: spec("PATTERN_METAL", { pattern: "linen" }) },
  { label: "leather emboss", spec: spec("PATTERN_METAL", { pattern: "leather" }) },
  { label: "planked wood", spec: spec("WOOD", { plankWidth: 0.25 }) },
  { label: "frosted glass", spec: spec("GLASS", { frosted: true }) },
  { label: "terrazzo", spec: spec("GRANITE", { speckleSize: 0.9, speckleColors: ["#b04a3a", "#e8e2d4"] }) },
];

describe("generate", () => {
  it("is deterministic: the same spec gives the same pixels", () => {
    for (const { spec: s } of VARIANTS) {
      expect(bufferHash(generate(s, 64))).toBe(bufferHash(generate(s, 64)));
    }
  });

  it("a different seed gives a different texture", () => {
    for (const family of FAMILIES) {
      if (family === "SOLID") continue; // still varies, checked below with its own noise
      expect(bufferHash(generate(spec(family, {}, 1), 64))).not.toBe(bufferHash(generate(spec(family, {}, 2), 64)));
    }
    expect(bufferHash(generate(spec("SOLID", {}, 1), 64))).not.toBe(bufferHash(generate(spec("SOLID", {}, 2), 64)));
  });

  it("returns a size×size RGBA buffer with sane material scalars", () => {
    for (const { spec: s } of VARIANTS) {
      const g = generate(s, 32);
      expect(g.size).toBe(32);
      expect(g.albedo.length).toBe(32 * 32 * 4);
      expect(g.roughness).toBeGreaterThanOrEqual(0);
      expect(g.roughness).toBeLessThanOrEqual(1);
      expect(g.metalness).toBeGreaterThanOrEqual(0);
      expect(g.metalness).toBeLessThanOrEqual(1);
    }
  });

  it("clamps the requested size", () => {
    const s = spec("SOLID");
    expect(generate(s, 1).size).toBeGreaterThanOrEqual(8);
    expect(generate(s, 1e6).size).toBeLessThanOrEqual(2048);
    expect(generate(s, 33.7).size).toBe(33);
  });

  it("every family and variant produces non-uniform output", () => {
    for (const { label, spec: s } of VARIANTS) {
      expect(stdDev(generate(s, 64)), label).toBeGreaterThan(0.4);
    }
  });

  it("tiles seamlessly: the wrap edge is no harsher than an interior step", () => {
    for (const { label, spec: s } of VARIANTS) {
      const g = generate(s, 128);
      const colSeam = columnDiff(g, g.size - 1, 0);
      const rowSeam = rowDiff(g, g.size - 1, 0);
      expect(colSeam, `${label} column seam`).toBeLessThanOrEqual(meanNeighbourDiff(g, "col") * 3 + 1);
      expect(rowSeam, `${label} row seam`).toBeLessThanOrEqual(meanNeighbourDiff(g, "row") * 3 + 1);
    }
  });

  it("metals are metallic, the mirror is smooth, glass is transparent", () => {
    expect(generate(spec("BRUSHED_METAL"), 16).metalness).toBeGreaterThan(0.8);
    expect(generate(spec("BRUSHED_METAL", { mirror: true }), 16).roughness).toBeLessThan(0.1);
    const glass = generate(spec("GLASS", { opacity: 0.3 }), 16);
    expect(glass.metalness).toBe(0);
    expect(glass.transparent).toBeCloseTo(0.3);
    expect(generate(spec("MARBLE"), 16).transparent).toBeUndefined();
  });

  it("the tint changes the colour of brushed metal", () => {
    const mean = (g: Generated) => {
      let r = 0;
      let b = 0;
      for (let i = 0; i < g.albedo.length; i += 4) {
        r += g.albedo[i];
        b += g.albedo[i + 2];
      }
      return { r, b };
    };
    const steel = mean(generate(spec("BRUSHED_METAL", { tint: "steel" }), 32));
    const gold = mean(generate(spec("BRUSHED_METAL", { tint: "gold" }), 32));
    expect(gold.r / gold.b).toBeGreaterThan(steel.r / steel.b * 1.2);
  });
});

describe("normalizeProcedural", () => {
  it("fills in every default", () => {
    const s = normalizeProcedural({ family: "MARBLE" });
    expect(s).not.toBeNull();
    expect(s!.seed).toEqual(expect.any(Number));
    expect(s!.params).toMatchObject({ baseColor: expect.stringMatching(/^#[0-9a-f]{6}$/), veinDensity: expect.any(Number) });
  });

  it("clamps numbers into range", () => {
    const s = normalizeProcedural({ family: "MARBLE", params: { veinDensity: 9, veinScale: -3 } });
    expect(s!.params!.veinDensity).toBe(1);
    expect(s!.params!.veinScale).toBeGreaterThan(0);
    const w = normalizeProcedural({ family: "WOOD", params: { plankWidth: 5 } });
    expect(w!.params!.plankWidth).toBeLessThanOrEqual(0.5);
    const g = normalizeProcedural({ family: "GLASS", params: { opacity: -1 } });
    expect(g!.params!.opacity).toBeGreaterThan(0);
  });

  it("normalises the seed to an unsigned 32-bit integer", () => {
    expect(normalizeProcedural({ family: "SOLID", seed: -1 })!.seed).toBe(0xffffffff);
    expect(normalizeProcedural({ family: "SOLID", seed: 3.9 })!.seed).toBe(3);
  });

  it("drops unknown params and lower-cases hex", () => {
    const s = normalizeProcedural({ family: "SOLID", params: { color: "#ABCDEF", evil: "<script>" } });
    expect(s!.params).not.toHaveProperty("evil");
    expect(s!.params!.color).toBe("#abcdef");
  });

  it("rejects bad input", () => {
    expect(normalizeProcedural(null)).toBeNull();
    expect(normalizeProcedural("MARBLE")).toBeNull();
    expect(normalizeProcedural({})).toBeNull();
    expect(normalizeProcedural({ family: "PLUTONIUM" })).toBeNull();
    expect(normalizeProcedural({ family: "MARBLE", params: { baseColor: "red" } })).toBeNull();
    expect(normalizeProcedural({ family: "MARBLE", params: { baseColor: "#fff" } })).toBeNull();
    expect(normalizeProcedural({ family: "MARBLE", params: { veinColor: "url(javascript:x)" } })).toBeNull();
    expect(normalizeProcedural({ family: "GRANITE", params: { speckleColors: [] } })).toBeNull();
    expect(normalizeProcedural({ family: "GRANITE", params: { speckleColors: ["#000000", "#111111", "#222222", "#333333"] } })).toBeNull();
    expect(normalizeProcedural({ family: "GRANITE", params: { speckleColors: ["nope"] } })).toBeNull();
    expect(normalizeProcedural({ family: "MARBLE", params: { veinDensity: "lots" } })).toBeNull();
    expect(normalizeProcedural({ family: "MARBLE", params: { veinDensity: Number.NaN } })).toBeNull();
    expect(normalizeProcedural({ family: "BRUSHED_METAL", params: { tint: "unobtanium" } })).toBeNull();
    expect(normalizeProcedural({ family: "BRUSHED_METAL", params: { mirror: "yes" } })).toBeNull();
    expect(normalizeProcedural({ family: "SOLID", seed: "abc" })).toBeNull();
    expect(normalizeProcedural({ family: "SOLID", params: [] })).toBeNull();
  });
});

describe("specHash", () => {
  it("is stable across key order and differs by content", () => {
    const a = normalizeProcedural({ family: "MARBLE", params: { veinDensity: 0.3, baseColor: "#ffffff" }, seed: 4 })!;
    const b = normalizeProcedural({ seed: 4, params: { baseColor: "#FFFFFF", veinDensity: 0.3 }, family: "MARBLE" })!;
    expect(specHash(a)).toBe(specHash(b));
    expect(specHash(a)).not.toBe(specHash({ ...a, seed: 5 }));
    expect(specHash(a)).toMatch(/^[a-z0-9-]+$/);
  });
});
