import { describe, expect, it } from "vitest";
import { allGuideSlugs } from "../guides";
import { ALL_CATEGORY_CONTENT, categoryContentBySlug } from "./index";
import { contentWordCount, validateCategoryContent, withYear } from "./types";

describe("category content quality gate", () => {
  it("every page passes the gate", () => {
    expect(() => validateCategoryContent(ALL_CATEGORY_CONTENT, allGuideSlugs())).not.toThrow();
  });

  it("every page carries substantial unique text", () => {
    for (const c of ALL_CATEGORY_CONTENT)
      expect(contentWordCount(c), c.slug).toBeGreaterThanOrEqual(400);
  });

  it("rejects a hand-typed price", () => {
    const first = ALL_CATEGORY_CONTENT[0];
    const priced = { ...first, faq: [...first.faq, { q: "السعر؟", a: "حوالي 150,000 جنيه" }] };
    expect(() => validateCategoryContent([priced], allGuideSlugs())).toThrow("currency");
  });

  it("rejects thin pages, long titles, duplicates and dangling guide links", () => {
    const first = ALL_CATEGORY_CONTENT[0];
    expect(() => validateCategoryContent([{ ...first, sections: first.sections.slice(0, 1) }], allGuideSlugs())).toThrow();
    expect(() => validateCategoryContent([{ ...first, metaTitleAr: "ا".repeat(61) }], allGuideSlugs())).toThrow("meta title");
    expect(() => validateCategoryContent([first, { ...first }], allGuideSlugs())).toThrow("duplicate");
    expect(() => validateCategoryContent([{ ...first, relatedGuides: ["missing"] }], allGuideSlugs())).toThrow("unknown related guide");
  });

  it("titles stay within 60 characters once the year is filled in", () => {
    for (const c of ALL_CATEGORY_CONTENT) expect(withYear(c.metaTitleAr, 2099).length, c.slug).toBeLessThanOrEqual(60);
  });

  it("looks pages up by slug", () => {
    expect(categoryContentBySlug("geared-machines")?.h1Ar).toContain("ماكينة أسانسير جير");
    expect(categoryContentBySlug("nope")).toBeUndefined();
  });
});
