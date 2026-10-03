import { Logger } from "@nestjs/common";
import { CatalogItem } from "./bom-types";
import { expandCandidates, itemsForAlternative, parseAlternatives } from "./alternatives";

const item = (over: Partial<CatalogItem>): CatalogItem => ({
  id: over.id!, name: over.name ?? over.id!, categoryId: over.categoryId ?? "geared",
  categoryParentId: over.categoryParentId ?? "machines", brandId: over.brandId ?? null,
  specifications: over.specifications ?? null,
  minSupplierPrice: over.minSupplierPrice === undefined ? 100 : over.minSupplierPrice,
});

const catalog: CatalogItem[] = [
  item({ id: "it10", brandId: "montanari", specifications: { "المنشأ": "إيطالي", "القدرة": "10 حصان" }, minSupplierPrice: 140 }),
  item({ id: "it10b", brandId: "gem", specifications: { "المنشأ": "إيطالي", "القدرة": "10 حصان" }, minSupplierPrice: 130 }),
  item({ id: "tr10", brandId: "akis", specifications: { "المنشأ": "تركي", "القدرة": "10 حصان" }, minSupplierPrice: 85 }),
  item({ id: "it7", brandId: "gem", specifications: { "المنشأ": "إيطالي", "القدرة": "7.5 حصان" } }),
  item({ id: "nolist", specifications: { "المنشأ": "إيطالي", "القدرة": "12 حصان" }, minSupplierPrice: null }),
  item({ id: "door", categoryId: "auto-doors", categoryParentId: "doors" }),
];
const ctx = { requiredHp: 10, machineType: "GEARED", machineOriginPreference: "TURKEY",
  originAr: (o: string) => (o === "TURKEY" ? "تركي" : o === "ITALY" ? "إيطالي" : null) };

describe("parseAlternatives", () => {
  it("returns [] for null/undefined", () => {
    expect(parseAlternatives(undefined)).toEqual([]);
    expect(parseAlternatives(null)).toEqual([]);
  });
  it("rejects a non-array or an alternative without categoryId", () => {
    expect(() => parseAlternatives({})).toThrow();
    expect(() => parseAlternatives([{ label: "x" }])).toThrow(/القسم/);
  });
  it("rejects unknown spec operators", () => {
    expect(() => parseAlternatives([{ categoryId: "c", specs: [{ key: "k", op: "like", value: "v" }] }])).toThrow();
  });
  it("keeps valid alternatives", () => {
    const alts = parseAlternatives([{ categoryId: "c", specs: [{ key: "k", op: "gte", value: 1, unit: "حصان" }] }]);
    expect(alts[0].specs![0].op).toBe("gte");
  });
});

describe("itemsForAlternative", () => {
  it("matches category or parent category, specs and brands; cheapest first, unlisted last", () => {
    const got = itemsForAlternative(
      { categoryId: "machines", specs: [{ key: "القدرة", op: "gte", value: "=requiredHp", unit: "حصان" }] },
      ctx, catalog,
    ).map((i) => i.id);
    expect(got).toEqual(["tr10", "it10b", "it10", "nolist"]);
  });

  it("brandIds is an OR filter", () => {
    const got = itemsForAlternative({ categoryId: "geared", brandIds: ["montanari", "akis"] }, ctx, catalog).map((i) => i.id);
    expect(got.sort()).toEqual(["it10", "tr10"]);
  });

  it("pinned items come first in given order and must still be in the catalogue", () => {
    const got = itemsForAlternative({ categoryId: "geared", pinnedItemIds: ["it10", "deleted-item"] }, ctx, catalog).map((i) => i.id);
    expect(got[0]).toBe("it10");
    expect(got).not.toContain("deleted-item");
  });

  it("coverage mode (ctx null) treats '=' values as wildcards and ignores when", () => {
    const got = itemsForAlternative(
      { categoryId: "geared", when: "machineType == 'GEARLESS'", specs: [{ key: "القدرة", op: "gte", value: "=requiredHp" }] },
      null, catalog,
    ).map((i) => i.id);
    expect(got).toHaveLength(5);
  });
});

describe("expandCandidates", () => {
  it("walks alternatives in order, de-duplicating", () => {
    const alts = [
      { categoryId: "geared", specs: [{ key: "المنشأ", op: "eq" as const, value: "=originAr(machineOriginPreference)" }, { key: "القدرة", op: "eq" as const, value: "=requiredHp" }] },
      { categoryId: "geared", specs: [{ key: "المنشأ", op: "eq" as const, value: "إيطالي" }, { key: "القدرة", op: "eq" as const, value: "=requiredHp" }] },
      { categoryId: "geared", specs: [{ key: "القدرة", op: "eq" as const, value: "=requiredHp" }] },
    ];
    expect(expandCandidates(alts, ctx, catalog)).toEqual(["tr10", "it10b", "it10"]);
  });

  it("skips an alternative whose when is false", () => {
    const alts = [{ categoryId: "geared", when: "machineType == 'GEARLESS'" }, { categoryId: "auto-doors" }];
    expect(expandCandidates(alts, ctx, catalog)).toEqual(["door"]);
  });

  it("skips (does not throw on) a broken when or a broken '=' value", () => {
    const alts = [
      { categoryId: "geared", when: "machineType ==" },
      { categoryId: "geared", specs: [{ key: "القدرة", op: "gte" as const, value: "=noSuchVar +" }] },
      { categoryId: "auto-doors" },
    ];
    const warn = jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    try {
      expect(expandCandidates(alts, ctx, catalog)).toEqual(["door"]);
      expect(warn).toHaveBeenCalledTimes(2);
    } finally {
      warn.mockRestore();
    }
  });
});
