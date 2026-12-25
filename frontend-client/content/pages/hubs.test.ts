import { describe, expect, it } from "vitest";
import { allGuideSlugs } from "../guides";
import { ALL_CATEGORY_CONTENT } from "../categories";
import { validateCategoryContent } from "../categories/types";
import { faultCodesHub } from "./fault-codes-hub.data";
import { pricesHub } from "./prices-hub.data";
import { techniciansHub } from "./technicians-hub.data";
import { usedHub } from "./used-hub.data";

describe("hub page guides", () => {
  const hubs = [pricesHub, usedHub, techniciansHub, faultCodesHub];

  it("pass the category quality gate, unique against every category page", () => {
    expect(() => validateCategoryContent([...ALL_CATEGORY_CONTENT, ...hubs], allGuideSlugs())).not.toThrow();
  });

  it("link only categories that have a page", () => {
    const known = new Set(ALL_CATEGORY_CONTENT.map((c) => c.slug));
    for (const h of hubs) for (const s of h.relatedCategories) expect(known.has(s), `${h.slug} -> ${s}`).toBe(true);
  });
});

describe("category guides cover the catalogue", () => {
  it("cross-links only categories that have a guide of their own", () => {
    const known = new Set(ALL_CATEGORY_CONTENT.map((c) => c.slug));
    for (const c of ALL_CATEGORY_CONTENT) for (const s of c.relatedCategories) expect(known.has(s), `${c.slug} -> ${s}`).toBe(true);
  });
});
