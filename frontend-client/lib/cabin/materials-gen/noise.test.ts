import { describe, expect, it } from "vitest";
import { mulberry32 } from "./prng";
import { createNoise } from "./noise";

describe("mulberry32", () => {
  it("is deterministic and in [0, 1)", () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    for (let i = 0; i < 100; i++) {
      const v = a();
      expect(v).toBe(b());
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});

describe("periodic noise", () => {
  const n = createNoise(9);

  it("repeats exactly with its period on both axes", () => {
    for (const [x, y] of [
      [0.3, 0.7],
      [2.25, 1.5],
      [4.9, 3.1],
    ]) {
      expect(n.noise(x + 5, y, 5, 3)).toBeCloseTo(n.noise(x, y, 5, 3), 10);
      expect(n.noise(x, y + 3, 5, 3)).toBeCloseTo(n.noise(x, y, 5, 3), 10);
      expect(n.noise(x - 5, y - 3, 5, 3)).toBeCloseTo(n.noise(x, y, 5, 3), 10);
    }
  });

  it("stays roughly within [-1, 1] and is not flat", () => {
    let min = Infinity;
    let max = -Infinity;
    for (let i = 0; i < 2000; i++) {
      const v = n.noise((i * 0.137) % 8, (i * 0.291) % 8, 8, 8);
      min = Math.min(min, v);
      max = Math.max(max, v);
    }
    expect(min).toBeGreaterThanOrEqual(-1.01);
    expect(max).toBeLessThanOrEqual(1.01);
    expect(max - min).toBeGreaterThan(0.8);
  });

  it("fbm over the unit square wraps at u = 0/1", () => {
    for (const v of [0.1, 0.5, 0.93]) {
      expect(n.fbm(0, v, 3, 2, 4)).toBeCloseTo(n.fbm(1, v, 3, 2, 4), 10);
      expect(n.fbm(v, 0, 3, 2, 4)).toBeCloseTo(n.fbm(v, 1, 3, 2, 4), 10);
    }
  });
});
