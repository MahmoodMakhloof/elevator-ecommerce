import { describe, expect, it } from "vitest";
import { CEILING_PATTERNS, ceilingPatternById, ceilingPatternSvg } from "./ceiling-patterns";

/** Split path data into commands and their numbers; only M/L/C/Z are allowed. */
function parse(d: string) {
  const tokens = d.match(/[A-Za-z]|-?\d*\.?\d+(?:e-?\d+)?/g) ?? [];
  const cmds: string[] = [];
  const nums: number[] = [];
  for (const t of tokens) {
    if (/[A-Za-z]/.test(t)) cmds.push(t);
    else nums.push(Number(t));
  }
  return { cmds, nums };
}

describe("ceiling patterns", () => {
  it("has 24 uniquely named, bilingual patterns", () => {
    expect(CEILING_PATTERNS).toHaveLength(24);
    expect(new Set(CEILING_PATTERNS.map((p) => p.id)).size).toBe(24);
    for (const p of CEILING_PATTERNS) {
      expect(p.name.length).toBeGreaterThan(2);
      expect(p.nameAr.length).toBeGreaterThan(2);
    }
  });

  it("draws only closed M/L/C/Z shapes inside the solid border", () => {
    for (const p of CEILING_PATTERNS) {
      const d = p.path();
      const { cmds, nums } = parse(d);
      expect(cmds.length, p.id).toBeGreaterThan(2);
      expect(cmds.every((c) => "MLCZ".includes(c)), p.id).toBe(true);
      expect(cmds.filter((c) => c === "M").length, p.id).toBe(cmds.filter((c) => c === "Z").length);
      expect(nums.length % 2, p.id).toBe(0);
      for (const n of nums) {
        expect(Number.isFinite(n), p.id).toBe(true);
        expect(n, p.id).toBeGreaterThanOrEqual(0.1);
        expect(n, p.id).toBeLessThanOrEqual(0.9);
      }
    }
  });

  it("is deterministic", () => {
    for (const p of CEILING_PATTERNS) expect(p.path()).toBe(p.path());
  });

  it("looks patterns up by id and renders a standalone swatch", () => {
    expect(ceilingPatternById("STAR_8")?.nameAr).toBe("نجمة ثمانية");
    expect(ceilingPatternById("NOPE")).toBeUndefined();
    const svg = ceilingPatternSvg("DOTS", { size: 64 });
    expect(svg).toMatch(/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg"/);
    expect(svg).toContain('fill-rule="evenodd"');
  });
});
