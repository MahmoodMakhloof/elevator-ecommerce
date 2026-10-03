import { computeCoverage } from "./coverage";
import { CatalogItem } from "./bom-types";

const it_ = (id: string, categoryId: string, parent: string | null, price: number | null = 10, specs: any = null): CatalogItem =>
  ({ id, name: id, categoryId, categoryParentId: parent, brandId: null, specifications: specs, minSupplierPrice: price });

const categories = [
  { id: "machines", name: "Machines", nameAr: "الماكينات", parentId: null },
  { id: "geared", name: "Geared", nameAr: "ماكينات جير", parentId: "machines" },
  { id: "contactors", name: "Contactors", nameAr: "كونتاكتورات", parentId: null },
  { id: "doors", name: "Doors", nameAr: "الأبواب", parentId: null },
];

describe("computeCoverage", () => {
  const catalog = [
    it_("m1", "geared", "machines", 10, { "القدرة": "10 حصان" }),
    it_("m2", "geared", "machines", null, { "القدرة": "12 حصان" }),
    it_("c1", "contactors", null),
    it_("d1", "doors", null),
  ];
  const pattern = {
    id: "p", name: "P",
    coverageExclusions: { categoryIds: ["contactors"], itemIds: [] },
    items: [
      { id: "L1", label: "الماكينة", productRole: "machine", alternatives: [
        { categoryId: "machines", specs: [{ key: "القدرة", op: "gte", value: "=requiredHp" }] },
        { label: "ميت", categoryId: "no-such-category" },
      ] },
      { id: "L2", label: "ماكينة 12", productRole: "m12", alternatives: [
        { categoryId: "geared", specs: [{ key: "القدرة", op: "eq", value: "12 حصان" }] },
      ] },
    ],
  };

  const report = computeCoverage({ pattern, catalog, categories });

  it("covers via category/parent with expression specs as wildcards", () => {
    expect(report.totals.covered).toBe(2);
  });
  it("excluded categories are not listed as uncovered", () => {
    expect(report.totals.excluded).toBe(1);
    expect(report.uncovered).toEqual([{ categoryId: "doors", categoryName: "الأبواب", items: [{ id: "d1", name: "d1" }] }]);
    expect(report.totals.coveredPct).toBe(67); // 2 / (4 - 1)
  });
  it("reports dead alternatives and unsupplied lines", () => {
    expect(report.deadAlternatives).toEqual([{ lineId: "L1", lineLabel: "الماكينة", index: 1, label: "ميت" }]);
    expect(report.unsuppliedLines).toEqual([{ lineId: "L2", lineLabel: "ماكينة 12" }]);
  });
  it("treats a pattern with malformed alternatives JSON as no alternatives", () => {
    const r = computeCoverage({ pattern: { ...pattern, items: [{ id: "X", label: null, productRole: "x", alternatives: "garbage" }] }, catalog, categories });
    expect(r.totals.covered).toBe(0);
  });
});
