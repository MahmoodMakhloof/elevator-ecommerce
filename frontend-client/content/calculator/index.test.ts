import { describe, expect, it } from "vitest";
import { allGuideSlugs } from "../guides";
import { ALL_CATEGORY_CONTENT } from "../categories";
import { validateCategoryContent } from "../categories/types";
import { pricesHub } from "../pages/prices-hub.data";
import { clampFloors } from "@/lib/calculator/estimate";
import { CAPACITIES, TIERS } from "@/lib/calculator/types";
import { PRICE_SCENARIOS, calculatorPage } from ".";
import { HAND_TYPED_MONEY, uniqueArabicWords } from "./types";

const ALL = [calculatorPage, ...PRICE_SCENARIOS];

describe("calculator content", () => {
  it("passes the category quality gate, unique against every other guide page", () => {
    expect(() =>
      validateCategoryContent([...ALL_CATEGORY_CONTENT, pricesHub, ...ALL], allGuideSlugs()),
    ).not.toThrow();
  });

  it.each(ALL.map((c) => [c.slug, c]))("%s has ≥ 300 unique Arabic words", (_slug, c) => {
    expect(uniqueArabicWords(c)).toBeGreaterThanOrEqual(300);
  });

  it.each(ALL.map((c) => [c.slug, c]))("%s has no hand-typed prices", (_slug, c) => {
    const text = JSON.stringify({ ...c, preset: undefined });
    expect(text.match(HAND_TYPED_MONEY)).toBeNull();
  });

  it("presets are valid calculator inputs", () => {
    for (const c of ALL) {
      expect(TIERS).toContain(c.preset.tier);
      expect(CAPACITIES).toContain(c.preset.capacity);
      expect(clampFloors(c.preset.floors, c.preset.buildingType)).toBe(c.preset.floors);
    }
  });

  it("the money guard catches typed figures", () => {
    for (const bad of ["يبدأ من 350000", "حوالي 350,000", "بـ 5 مليون", "500 جنيه", "EGP 100"]) {
      expect(bad).toMatch(HAND_TYPED_MONEY);
    }
    expect("حمولة 1000 كجم و 13 فرد").not.toMatch(HAND_TYPED_MONEY);
  });
});
