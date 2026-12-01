import { describe, expect, it } from "vitest";
import { MAX_MARKET_LINES, planStoreLines, previewToGuestLines, toMarketRequest, type BomEstimate, type OutputLine } from "./bom-tool";

const est = (lines: BomEstimate["lines"]): BomEstimate => ({
  lines,
  summary: { currency: "EGP", subtotal: 0, low: 0, high: 0, spread: 0.1, pricedLines: 0, unpricedLines: 0, totalLines: lines.length, marketHistory: "UNAVAILABLE" },
});

const lines: OutputLine[] = [
  { key: "a", name: "Door", quantity: 2, unit: "SET", specs: "80 cm" },
  { key: "b", name: "Rails", quantity: 12.5, unit: "M" },
  { key: "c", name: "Custom part", quantity: 1, unit: "PCS" },
  { key: "d", name: "Gone", quantity: 1, unit: "PCS" },
];

describe("planStoreLines", () => {
  it("adds priced catalog lines (whole quantities) and explains the rest", () => {
    const plan = planStoreLines(
      lines,
      est([
        { key: "a", itemId: "i1", source: "CATALOG", unitPrice: 100, total: 200, inStock: true },
        { key: "b", itemId: "i2", source: "CATALOG", unitPrice: 10, total: 125, inStock: false },
        { key: "c", itemId: null, source: "NONE", unitPrice: null, total: null, inStock: false },
        { key: "d", itemId: "i4", source: "NONE", unitPrice: null, total: null, inStock: false },
      ]),
    );
    expect(plan.add).toEqual([
      { key: "a", itemId: "i1", quantity: 2, name: "Door", limitedStock: false },
      { key: "b", itemId: "i2", quantity: 13, name: "Rails", limitedStock: true },
    ]);
    expect(plan.skipped).toEqual([
      { key: "c", name: "Custom part", reason: "noMatch" },
      { key: "d", name: "Gone", reason: "noPrice" },
    ]);
  });

  it("without an estimate nothing can be added", () => {
    expect(planStoreLines(lines, null).add).toHaveLength(0);
  });
});

describe("toMarketRequest", () => {
  it("first line is the title, the rest PART lines with unit and specs", () => {
    const r = toMarketRequest(lines, (u) => ({ SET: "طقم", M: "متر" })[u] ?? u)!;
    expect(r.title).toBe("Door");
    expect(r.quantity).toBe(2);
    expect(r.lines[0]).toEqual({ name: "Rails", quantity: 13, unit: "متر", notes: "" });
    expect(r.lines).toHaveLength(3);
    expect(r.dropped).toBe(0);
  });

  it("caps at 30 lines in total and skips empty ones", () => {
    const many = Array.from({ length: 40 }, (_, i) => ({ key: `k${i}`, name: i === 0 ? "  " : `P${i}`, quantity: 1 }));
    const r = toMarketRequest(many)!;
    expect(r.title).toBe("P1");
    expect(r.lines).toHaveLength(MAX_MARKET_LINES - 1);
    expect(r.dropped).toBe(39 - MAX_MARKET_LINES);
    expect(toMarketRequest([])).toBeNull();
  });
});

describe("previewToGuestLines", () => {
  it("keeps the catalog id for the estimate and the cart", () => {
    const [g] = previewToGuestLines(
      [{ key: "l1", category: "DOOR", productRole: "Door", quantity: 1, unit: "SET", requiredAttributes: {}, itemId: "i1", item: { id: "i1", name: "Auto door", nameAr: "باب", image: null } }],
      "ar",
    );
    expect(g.itemId).toBe("i1");
    expect(g.itemName).toBe("باب");
  });
});
