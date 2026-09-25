import { describe, expect, it } from "vitest";
import { allGuideSlugs } from "../guides";
import { ALL_CATEGORY_CONTENT } from "../categories";
import { validateCategoryContent } from "../categories/types";
import { pricesHub } from "./prices-hub.data";

describe("prices hub content", () => {
  it("passes the category quality gate, unique against every category page", () => {
    expect(() => validateCategoryContent([...ALL_CATEGORY_CONTENT, pricesHub], allGuideSlugs())).not.toThrow();
  });
});
