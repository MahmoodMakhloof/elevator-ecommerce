import { describe, expect, it } from "vitest";
import {
  buildBatchItems,
  buyLines,
  catalogBatchItem,
  freeItemValid,
  groupByBatch,
  lineMode,
  nextMode,
  parseMode,
  quoteLines,
} from "./cart-mode";

describe("cart line mode", () => {
  it("reads old saved lines (no mode) as BUY, unpriced lines as QUOTE", () => {
    expect(lineMode({ price: 100 })).toBe("BUY");
    expect(lineMode({ price: 100, mode: undefined })).toBe("BUY");
    expect(lineMode({ price: 100, mode: "junk" })).toBe("BUY");
    expect(lineMode({ price: 0 })).toBe("QUOTE");
    expect(lineMode({ price: 0, mode: "BUY" })).toBe("QUOTE");
    expect(lineMode({ price: 100, mode: "QUOTE" })).toBe("QUOTE");
  });

  it("splits the cart into section A and B", () => {
    const lines = [{ price: 10 }, { price: 0 }, { price: 5, mode: "QUOTE" as const }];
    expect(buyLines(lines)).toEqual([{ price: 10 }]);
    expect(quoteLines(lines)).toHaveLength(2);
  });

  it("never moves a quote-only line to BUY", () => {
    expect(nextMode({ price: 0 }, "BUY")).toBe("QUOTE");
    expect(nextMode({ price: 9 }, "BUY")).toBe("BUY");
    expect(nextMode({ price: 9 }, "QUOTE")).toBe("QUOTE");
  });

  it("accepts only known modes from stored JSON", () => {
    expect(parseMode("QUOTE")).toBe("QUOTE");
    expect(parseMode("BUY")).toBe("BUY");
    expect(parseMode("quote")).toBeUndefined();
    expect(parseMode(null)).toBeUndefined();
  });
});

describe("batch request body", () => {
  const line = {
    item: { id: "it-1", name: "Rope", nameAr: "حبل", category: { id: "c1" } },
    quantity: 3,
    quote: { condition: "ANY" as const, note: "  8 mm  ", images: ["/m/a.jpg"] },
  };

  it("sends the catalog id, quantity, condition, note and extra photos", () => {
    expect(catalogBatchItem(line)).toEqual({
      storeItemId: "it-1",
      title: "حبل",
      quantity: 3,
      condition: "ANY",
      customerNote: "8 mm",
      images: ["/m/a.jpg"],
    });
  });

  it("defaults condition to NEW and clamps quantity to 1..999", () => {
    const b = catalogBatchItem({ ...line, quantity: 5000, quote: undefined });
    expect(b.condition).toBe("NEW");
    expect(b.quantity).toBe(999);
    expect(b.customerNote).toBeUndefined();
    expect(catalogBatchItem({ ...line, quantity: 0 }).quantity).toBe(1);
  });

  it("free items need a title or a photo", () => {
    expect(freeItemValid({ title: "x", images: [] })).toBe(false);
    expect(freeItemValid({ title: "باب", images: [] })).toBe(true);
    expect(freeItemValid({ title: "", images: ["/m/p.jpg"] })).toBe(true);
  });

  it("builds catalog lines then valid free items, capped at 20", () => {
    const free = [
      { key: "a", title: "باب كابينة", note: "", images: [], quantity: 1, condition: "NEW" as const },
      { key: "b", title: "", note: "", images: [], quantity: 1, condition: "NEW" as const },
    ];
    const items = buildBatchItems([line], free)!;
    expect(items).toHaveLength(2);
    expect(items[1]).toEqual({ title: "باب كابينة", quantity: 1, condition: "NEW" });
    expect(buildBatchItems([], [])).toBeNull();
    expect(buildBatchItems(Array.from({ length: 21 }, () => line), [])).toBeNull();
  });
});

describe("grouped «طلباتي»", () => {
  it("folds requests that share a batchId into one row", () => {
    const g = groupByBatch([
      { id: "1", batchId: "b", batchSize: 2 },
      { id: "2" },
      { id: "3", batchId: "b", batchSize: 2 },
      { id: "4", batchId: "solo", batchSize: 1 },
    ]);
    expect(g.map((x) => x.kind)).toEqual(["batch", "single", "single"]);
    expect(g[0]).toMatchObject({ batchId: "b", rows: [{ id: "1" }, { id: "3" }] });
  });
});
