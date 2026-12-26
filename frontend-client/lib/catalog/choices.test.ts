import { describe, expect, it } from "vitest";
import { ALL_CATEGORY_CONTENT } from "@/content/categories";
import { SHELF_WORDS } from "@/content/categories/choices";
import { withYear } from "@/content/categories/types";
import {
  choiceDescription,
  choiceHeading,
  choiceLead,
  choiceName,
  choicePath,
  choicePhrase,
  choiceQuestions,
  choiceTitle,
  columnsOf,
  computedQuestions,
  goesWith,
  makersOf,
  modelsOf,
  spanOf,
  type Choice,
  type Shelf,
  type ShelfIndex,
  type ShelfModel,
} from "./choices";
import shelves from "./__fixtures__/shelves.json";

// The choices the live catalogue had on 2026-12-26: every page they make must read well, not only the ones looked at.
const LIVE = shelves as { shelf: string; facets: Choice[] }[];
const PAGES = LIVE.flatMap((s) => s.facets.filter((f) => !f.brandPage).map((choice) => ({ shelf: s.shelf, choice })));

const NO_PRICE = { min: null, max: null, priced: 0 };
let n = 0;
const model = (facts: ShelfModel["facts"], facets: string[], brand?: [string, string]): ShelfModel => ({
  id: `m${++n}`,
  slug: null,
  name: `m${n}`,
  nameAr: `موديل ${n}`,
  brand: brand ? { slug: brand[0], name: brand[0], nameAr: brand[1] } : null,
  facets,
  facts,
});
const shelfOf = (slug: string, facets: Choice[], models: ShelfModel[]): Shelf => ({ shelf: { id: "s", slug, name: slug, nameAr: slug, image: null }, total: models.length, facets, models });
const pageOf = (shelf: string, choice: Choice) => shelfOf(shelf, [choice], [model({}, [choice.slug]), model({}, [choice.slug]), model({}, [choice.slug])]);

describe("a choice most people ask for in other words", () => {
  const machines = { slug: "geared-machines", name: "Geared", nameAr: "ماكينات جير" };
  const turkish: Choice = { kind: "origin", slug: "turkish", ar: "تركي", en: "Turkish", count: 8 };

  it("is headed by both, priced in theirs, and named so in a list", () => {
    expect(choiceHeading(machines, turkish)).toBe("ماكينات مصاعد تركي: ماكينة أسانسير تركي جير");
    expect(choiceTitle(pageOf("geared-machines", turkish), turkish, 2026)).toBe("أسعار ماكينات مصاعد تركي 2026 — 8 موديلات | مونترا");
    expect(choiceName(machines, turkish)).toBe("ماكينات مصاعد تركي");
  });

  it("any other keeps the one phrase", () => {
    const spanish: Choice = { ...turkish, slug: "spanish", ar: "إسباني", en: "Spanish" };
    expect(choiceHeading(machines, spanish)).toBe("ماكينة أسانسير إسباني");
    expect(choiceName(machines, spanish)).toBe(choicePhrase(machines, spanish));
  });

  it("is a choice the live catalogue has", () => {
    for (const [shelf, words] of Object.entries(SHELF_WORDS))
      for (const slug of Object.keys(words.asked ?? {})) expect(PAGES.some((p) => p.shelf === shelf && p.choice.slug === slug), `${shelf}/${slug}`).toBe(true);
  });
});

describe("the pages of the live catalogue's choices", () => {
  it("has over a hundred of them, on shelves whose words are written", () => {
    expect(PAGES.length).toBeGreaterThan(100);
    for (const { shelf } of PAGES) expect(SHELF_WORDS[shelf], shelf).toBeDefined();
  });

  it("calls each by a phrase of its own, no two alike, in a title Google shows whole", () => {
    const phrases = PAGES.map(({ shelf, choice }) => choicePhrase({ slug: shelf, name: shelf, nameAr: null }, choice));
    expect(phrases.filter((p, i) => phrases.indexOf(p) !== i)).toEqual([]);
    const titles = PAGES.map(({ shelf, choice }) => choiceTitle(pageOf(shelf, choice), choice, 2026));
    for (const t of titles) expect(t.length, t).toBeLessThanOrEqual(60);
    // Nor the title of the shelf it stands on.
    const shelfTitles = ALL_CATEGORY_CONTENT.map((c) => withYear(c.metaTitleAr, 2026));
    expect(titles.filter((t) => shelfTitles.includes(t))).toEqual([]);
  });

  it("answers something of its own on every page, with nothing left unfilled and no price written", () => {
    for (const { shelf, choice } of PAGES) {
      const questions = choiceQuestions(pageOf(shelf, choice), choice, NO_PRICE);
      expect(questions.length, `${shelf}/${choice.slug}`).toBeGreaterThanOrEqual(2);
      const text = JSON.stringify(questions);
      expect(text, `${shelf}/${choice.slug}`).not.toMatch(/\{x|undefined|NaN|جنيه|ج\.م/);
      expect(new Set(questions.map((q) => q.q)).size).toBe(questions.length);
      expect(choiceDescription(pageOf(shelf, choice), choice).length).toBeLessThanOrEqual(156);
    }
  });

  it("names only shelves that exist as bought together", () => {
    const known = new Set(ALL_CATEGORY_CONTENT.map((c) => c.slug));
    for (const [slug, words] of Object.entries(SHELF_WORDS)) {
      expect(known.has(slug), slug).toBe(true);
      for (const other of words.goesWith) expect(known.has(other), `${slug} → ${other}`).toBe(true);
    }
  });
});

describe("a choice's words, from its models", () => {
  const italian: Choice = { kind: "origin", slug: "italian", ar: "إيطالي", en: "Italian", count: 4 };
  const ten: Choice = { kind: "power", slug: "10-hp", ar: "10 حصان", en: "10 HP", n: 10, count: 3 };
  const machines = shelfOf(
    "geared-machines",
    [italian, ten],
    [
      model({ power: "10 حصان", load: "630 كجم", origin: "إيطالي", speeds: "سرعتين" }, ["italian", "10-hp"], ["montanari", "مونتناري"]),
      model({ power: "9 حصان", load: "480 كجم", origin: "إيطالي", speeds: "سرعة واحدة" }, ["italian"], ["montanari", "مونتناري"]),
      model({ power: "7.3 كيلو وات", origin: "إيطالي" }, ["italian"], ["sicor", "سيكور"]),
      model({ power: "12 حصان", origin: "إيطالي" }, ["italian"], ["sicor", "سيكور"]),
      model({ power: "10 حصان", origin: "تركي", load: "630 كجم" }, ["10-hp"]),
      model({ power: "10 حصان", origin: "إسباني" }, ["10-hp"]),
    ],
  );

  it("counts makers and spans, and mixes no two units", () => {
    expect(makersOf(modelsOf(machines, italian)).map((m) => [m.slug, m.count])).toEqual([["sicor", 2], ["montanari", 2]]);
    expect(spanOf(modelsOf(machines, italian), "power")).toBe("من 9 إلى 12 حصان");
    expect(spanOf(modelsOf(machines, ten), "power")).toBeNull();
  });

  it("says in its lead what it holds, and a maker of few of them only as one among them", () => {
    expect(choiceLead(machines, italian)).toContain("4 ماكينات من سيكور ومونتناري بقدرات من 9 إلى 12 حصان");
    expect(choiceLead(machines, ten)).toContain("3 ماكينات منها مونتناري بمنشأ إيطالي وتركي وإسباني");
  });

  it("compares by what differs, never by the choice itself", () => {
    expect(columnsOf(machines, modelsOf(machines, italian), "origin")).toEqual(["power", "load"]);
    expect(columnsOf(machines, modelsOf(machines, ten), "power")).toEqual(["origin"]);
  });

  it("tells announced prices as they are, and none where there is none", () => {
    expect(choiceQuestions(machines, ten, NO_PRICE)[0].a).not.toMatch(/\d/);
    expect(choiceQuestions(machines, ten, { min: 100000, max: 150000, priced: 2 })[0].a).toContain("من 100,000 ج.م إلى 150,000 ج.م");
  });

  it("works out what the size itself answers", () => {
    expect(computedQuestions("geared-machines", ten)[0].a).toContain("نحو 7.4 كيلو وات");
    const of = (shelf: string, kind: Choice["kind"], size: number, unit: string) => computedQuestions(shelf, { kind, slug: "x", ar: `${size} ${unit}`, en: "", n: size, count: 3 })[0]?.a;
    expect(of("gearless-machines", "load", 630, "كجم")).toContain("8 أشخاص");
    expect(of("gearless-machines", "load", 1000, "كجم")).toContain("13 شخصًا");
    expect(of("steel-wire-ropes", "diameter", 11, "مم")).toContain("44 سم");
    expect(of("circuit-breakers", "current", 32, "أمبير")).toContain("6 مم²");
    expect(of("contactors", "current", 50, "أمبير")).toContain("22 كيلو وات");
    // A thin governor rope is not chosen by the traction sheave's rule.
    expect(of("steel-wire-ropes", "diameter", 6, "مم")).toBeUndefined();
  });

  it("leads a maker with a page of its own to that page", () => {
    expect(choicePath("geared-machines", { slug: "montanari", brandPage: true })).toBe("/brands/montanari");
    expect(choicePath("geared-machines", italian)).toBe("/categories/geared-machines/italian");
  });
});

describe("what goes with a choice", () => {
  const names = Object.fromEntries(ALL_CATEGORY_CONTENT.map((c) => [c.slug, c.h1Ar]));
  const all = LIVE.map((s) => ({ ...s, updatedAt: "", facets: s.facets.map((f) => ({ ...f, updatedAt: "" })) })) as ShelfIndex[];
  const linksOf = (shelf: string, slug: string) => {
    const choice = LIVE.find((s) => s.shelf === shelf)!.facets.find((f) => f.slug === slug)!;
    return goesWith(shelfOf(shelf, [choice], []), choice, all, names).map((l) => l.href);
  };

  it("pairs a machine with an inverter that carries it, and back", () => {
    expect(linksOf("geared-machines", "10-hp")).toContain("/categories/inverters-and-drives/7-5-kw");
    expect(linksOf("geared-machines", "12-hp")).toContain("/categories/inverters-and-drives/11-kw");
    expect(linksOf("inverters-and-drives", "7-5-kw")).toContain("/categories/geared-machines/10-hp");
  });

  it("keeps the size of a rail for its shoes, and an origin for the parts of one door", () => {
    expect(linksOf("guide-rails", "9-mm")).toContain("/categories/guide-shoes-and-liners/9-mm");
    expect(linksOf("door-locks", "turkish")).toEqual(["/categories/door-cams/turkish", "/categories/door-closers/turkish"]);
  });

  it("finds the same maker on other shelves, and every link once", () => {
    const links = linksOf("circuit-breakers", "schneider");
    expect(links).toEqual(expect.arrayContaining(["/categories/contactors/schneider", "/categories/overload-relays/schneider", "/categories/inverters-and-drives/schneider"]));
    expect(new Set(links).size).toBe(links.length);
  });
});
