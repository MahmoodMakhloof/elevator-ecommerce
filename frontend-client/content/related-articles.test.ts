import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PRICE_SCENARIOS, calculatorPage } from "./calculator";
import { ALL_CATEGORY_CONTENT } from "./categories";
import { RELATED_ARTICLES, RELATED_ARTICLE_SLUGS, relatedArticles } from "./related-articles";

/** The articles the server seeds, read from their source files. */
const DIR = join(__dirname, "../../backend/src/scripts/seo-blog/articles");
const seeded = readdirSync(DIR)
  .map((f) => readFileSync(join(DIR, f), "utf8").match(/^\s*slug: '([^']+)'/m)?.[1])
  .filter(Boolean);

describe("related articles", () => {
  it("name exactly the articles the server seeds", () => {
    expect([...RELATED_ARTICLE_SLUGS].sort()).toEqual([...seeded].sort());
  });

  it("give every category, price page and hub at least two articles", () => {
    const pages = [...ALL_CATEGORY_CONTENT, ...PRICE_SCENARIOS, calculatorPage].map((c) => c.slug);
    for (const slug of [...pages, "prices", "used", "technicians", "fault-codes"]) {
      expect(relatedArticles(slug).length, slug).toBeGreaterThanOrEqual(2);
    }
  });

  it("have a page behind every key", () => {
    const known = new Set([...ALL_CATEGORY_CONTENT, ...PRICE_SCENARIOS].map((c) => c.slug).concat("prices", "used", "technicians", "fault-codes"));
    for (const slug of Object.keys(RELATED_ARTICLES)) expect(known.has(slug), slug).toBe(true);
  });

  it("link every article from at least one page", () => {
    const linked = new Set(Object.values(RELATED_ARTICLES).flat());
    for (const slug of RELATED_ARTICLE_SLUGS) expect(linked.has(slug), slug).toBe(true);
  });
});
