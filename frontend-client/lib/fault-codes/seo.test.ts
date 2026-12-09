import { describe, expect, it } from "vitest";
import { codeJsonLd, faultAlternates, faultPath, faultSitemapEntries, faultUrl, langOf } from "./seo";

describe("fault-code SEO helpers", () => {
  it("builds encoded absolute URLs with ?lang=en for English", () => {
    const p = faultPath("test-brand", "tm-1", "x-00");
    expect(p).toBe("/fault-codes/test-brand/tm-1/x-00");
    expect(faultUrl(p, "ar").endsWith("/fault-codes/test-brand/tm-1/x-00")).toBe(true);
    expect(faultUrl(p, "en").endsWith("/fault-codes/test-brand/tm-1/x-00?lang=en")).toBe(true);
    expect(faultUrl(faultPath("كارت"), "ar").includes("%D9%83")).toBe(true);
  });

  it("hreflang lists ar, en and x-default; canonical follows the language", () => {
    const a = faultAlternates("/fault-codes", "en");
    expect(a.canonical).toBe(a.languages.en);
    expect(a.languages["x-default"]).toBe(a.languages.ar);
    expect(langOf("en")).toBe("en");
    expect(langOf("fr")).toBe("ar");
  });

  it("emits HowTo only when there are check steps", () => {
    const base = { url: "u", lang: "ar" as const, question: "q", meaning: "m", causes: [], title: "t" };
    expect(codeJsonLd({ ...base, steps: [] })).toHaveLength(1);
    expect(codeJsonLd({ ...base, steps: ["a", "b"] })).toHaveLength(2);
  });

  it("sitemap: nothing while empty; hub, brand, model and codes once each otherwise", () => {
    expect(faultSitemapEntries([])).toHaveLength(0);
    const rows = faultSitemapEntries([
      { brand: "b", model: "m", code: "x-00", updatedAt: "2026-01-01" },
      { brand: "b", model: "m", code: "x-01", updatedAt: "2026-02-01" },
    ]);
    expect(rows).toHaveLength(5);
    expect(rows[0].lastModified).toBe("2026-02-01");
  });
});
