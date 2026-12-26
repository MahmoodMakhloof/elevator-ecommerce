import { describe, expect, it } from "vitest";
import { PRICE_SCENARIOS, calculatorPage } from "@/content/calculator";
import { REVIEWED_WITHIN_DAYS, arThousands, headlineFloors, isReviewed, priceHeadline } from "./headline";
import { TABLE_FLOORS, type PriceRow } from "./price-table";
import { LIFT_CAPACITIES, LIFT_TIERS } from "./price";

/** A rate card like the live one: 28,000 a floor, more for a larger cabin and a better tier. */
const card = (floors: number[], scale = 1): PriceRow[] =>
  floors.flatMap((f) =>
    LIFT_CAPACITIES.flatMap((c, ci) =>
      LIFT_TIERS.map((tier, ti) => {
        const low = (234_000 + f * 28_000 + ci * 42_000 + ti * 60_000) * scale;
        return { floors: f, tier, capacity: c, doors: "SEMI_AUTOMATIC", machine: "GEARED", low, high: Math.round(low * 1.1) };
      }),
    ),
  );
const scenario = (slug: string) => PRICE_SCENARIOS.find((s) => s.slug === slug)!;
const of = (slug: string, scale = 1) => {
  const content = slug === calculatorPage.slug ? calculatorPage : scenario(slug);
  return priceHeadline(content, card(headlineFloors(content) ?? [], scale), 2026);
};

describe("priceHeadline", () => {
  it("a building's page says what that building costs, from its own table", () => {
    expect(of("5-floors-building")).toEqual({
      title: "تكلفة تركيب أسانسير 5 أدوار 2026: من 374 ألف جنيه | مونترا",
      description: "سعر أسانسير 5 أدوار لستة أفراد من 476 إلى 524 ألف جنيه بالتوريد والتركيب. جدول حسب الحمولة والفئة، وحاسبة تعطيك سعر عمارتك في دقيقة دون رقم هاتف.",
    });
    expect(of("12-floors-building").title).toBe("تكلفة تركيب أسانسير 12 دور 2026: من 570 ألف جنيه | مونترا");
  });

  it("a building too tall for six people speaks of its own cabin", () => {
    const content = scenario("12-floors-building");
    const tall = card([12]).filter((r) => r.capacity !== "320" && r.capacity !== "450");
    const { title, description } = priceHeadline(content, tall, 2026);
    expect(title).toBe("تكلفة تركيب أسانسير 12 دور 2026: من 654 ألف جنيه | مونترا");
    expect(description).toContain("سعر أسانسير 12 دورًا لعدد 8 أفراد من 714 إلى 785 ألف جنيه");
  });

  it("the calculator says the least of all, and the usual building", () => {
    const { title, description } = of(calculatorPage.slug);
    expect(title).toBe("تكلفة تركيب أسانسير 2026: من 290 ألف جنيه + حاسبة | مونترا");
    expect(description).toContain("5 أدوار لستة أفراد من 476 إلى 524 ألف جنيه");
  });

  it("a cabin size and a villa speak of theirs", () => {
    expect(of("4-persons").title).toBe("سعر أسانسير 4 أفراد 2026: من 290 ألف جنيه بالتركيب | مونترا");
    expect(of("6-persons").description).toContain("سعر أسانسير 6 أفراد لعمارة 5 أدوار من 476 إلى 524 ألف جنيه");
    expect(of("villa-home-elevator").title).toBe("سعر أسانسير فيلا ومنزلي 2026: من 290 ألف جنيه | مونترا");
  });

  it("every page fits what Google shows, at today's prices and at three times them", () => {
    for (const content of [calculatorPage, ...PRICE_SCENARIOS])
      for (const scale of [1, 3]) {
        const { title, description } = priceHeadline(content, card(headlineFloors(content) ?? [], scale), 2026);
        expect(title.length, title).toBeLessThanOrEqual(60);
        expect(description.length, description).toBeLessThanOrEqual(155);
      }
  });

  it("nothing priced, or a maintenance page: the written words", () => {
    const written = { title: "تكلفة تركيب أسانسير عمارة 5 أدوار 2026 | مونترا", description: scenario("5-floors-building").metaDescriptionAr };
    expect(priceHeadline(scenario("5-floors-building"), [], 2026)).toEqual(written);
    expect(headlineFloors(scenario("maintenance-monthly-cost"))).toBeNull();
    expect(priceHeadline(scenario("maintenance-monthly-cost"), [], 2026).title).toBe("تكلفة صيانة الاسانسير الشهرية 2026 — احسبها | مونترا");
  });

  it("a rate card left alone for two months gives no figure to a title", () => {
    const now = Date.parse("2026-12-26T12:00:00Z");
    const daysAgo = (d: number) => new Date(now - d * 86_400_000).toISOString();
    expect(isReviewed(daysAgo(1), now)).toBe(true);
    expect(isReviewed(daysAgo(REVIEWED_WITHIN_DAYS - 1), now)).toBe(true);
    expect(isReviewed(daysAgo(REVIEWED_WITHIN_DAYS + 1), now)).toBe(false);
    expect(isReviewed(null, now)).toBe(false);
  });

  it("asks for the heights its table shows", () => {
    expect(headlineFloors(calculatorPage)).toEqual(TABLE_FLOORS);
    expect(headlineFloors(scenario("5-floors-building"))).toEqual([5]);
    expect(headlineFloors(scenario("villa-home-elevator"))).toEqual([2]);
  });

  it("writes thousands and millions", () => {
    expect([374_000, 999_400, 1_000_000, 1_250_000].map(arThousands)).toEqual(["374 ألف", "999 ألف", "1 مليون", "1.3 مليون"]);
  });
});
