import { describe, expect, it } from "vitest";
import {
  SAMPLE_CABIN,
  applySheetReview,
  cabinAreas,
  computeCabinPrice,
  depositFor,
  isBigPriceJump,
  orderPayout,
  reviewPriceSheet,
  settleDeposit,
  type FactoryMaterial,
} from "./demo-math";

describe("isBigPriceJump", () => {
  it("flags changes over 40% either way", () => {
    expect(isBigPriceJump(1000, 1500)).toBe(true);
    expect(isBigPriceJump(1000, 500)).toBe(true);
  });

  it("does not flag changes at or under the threshold", () => {
    expect(isBigPriceJump(1000, 1400)).toBe(false);
    expect(isBigPriceJump(1000, 600)).toBe(false);
    expect(isBigPriceJump(1000, 1000)).toBe(false);
  });

  it("never flags when there is no current price", () => {
    expect(isBigPriceJump(0, 5000)).toBe(false);
  });
});

describe("reviewPriceSheet", () => {
  const current = [
    { id: "a", price: 1000, stock: 5 },
    { id: "b", price: 200, stock: 10 },
    { id: "c", price: 50, stock: 0 },
  ];

  it("marks updated and unchanged rows, with Arabic digits accepted", () => {
    const review = reviewPriceSheet(current, {
      a: { price: "١٬١٠٠", stock: "5" },
      b: { price: "200", stock: "١٠" },
      c: { price: "50", stock: "٣" },
    });
    expect(review.ok).toBe(true);
    if (!review.ok) return;
    expect(review.changedCount).toBe(2);
    const [a, b, c] = review.rows;
    expect(a).toMatchObject({ newPrice: 1100, priceChanged: true, stockChanged: false, bigJump: false });
    expect(b.changed).toBe(false);
    expect(c).toMatchObject({ priceChanged: false, stockChanged: true, newStock: 3 });
  });

  it("flags a big price jump", () => {
    const review = reviewPriceSheet(current, { a: { price: "2000", stock: "5" } });
    expect(review.ok && review.rows[0].bigJump).toBe(true);
  });

  it("rejects non-numeric, zero prices and fractional stock", () => {
    const review = reviewPriceSheet(current, {
      a: { price: "abc", stock: "5" },
      b: { price: "0", stock: "1" },
      c: { price: "50", stock: "1.5" },
    });
    expect(review).toEqual({ ok: false, invalidIds: ["a", "b", "c"] });
  });

  it("falls back to current values for rows without a draft", () => {
    const review = reviewPriceSheet(current, {});
    expect(review.ok && review.changedCount).toBe(0);
  });
});

describe("applySheetReview", () => {
  it("applies only approved, changed rows", () => {
    const current = [
      { id: "a", price: 1000, stock: 5 },
      { id: "b", price: 200, stock: 10 },
    ];
    const review = reviewPriceSheet(current, {
      a: { price: "1100", stock: "4" },
      b: { price: "250", stock: "10" },
    });
    if (!review.ok) throw new Error("expected ok");
    const next = applySheetReview(current, review.rows, ["a"]);
    expect(next).toEqual([
      { id: "a", price: 1100, stock: 4 },
      { id: "b", price: 200, stock: 10 },
    ]);
  });
});

describe("orderPayout", () => {
  it("sums qty × unit price", () => {
    expect(orderPayout([{ qty: 2, unitPrice: 1450 }, { qty: 1, unitPrice: 950 }])).toBe(3850);
    expect(orderPayout([])).toBe(0);
  });
});

describe("cabin pricing", () => {
  const materials: FactoryMaterial[] = [
    { id: "steel", group: "WALL", offered: true, price: 3000 },
    { id: "marble", group: "FLOOR", offered: true, price: 2000 },
    { id: "granite", group: "FLOOR", offered: true, price: null },
    { id: "led", group: "CEILING", offered: true, price: 4000 },
    { id: "center", group: "DOOR", offered: true, price: 18000 },
  ];
  const design = {
    ...SAMPLE_CABIN,
    materials: { WALL: "steel", FLOOR: "marble", CEILING: "led", DOOR: "center" },
  } as const;

  it("computes the sample cabin's areas", () => {
    expect(cabinAreas(SAMPLE_CABIN)).toEqual({ wall: 11, floor: 1.54, ceiling: 1.54 });
  });

  it("prices base + surfaces + door", () => {
    const p = computeCabinPrice({ basePrice: 80000, extraDoorPrice: 15000, materials, design });
    // 80000 + 11×3000 + 1.54×2000 + 1.54×4000 + 1×18000
    expect(p.total).toBe(80000 + 33000 + 3080 + 6160 + 18000);
    expect(p.complete).toBe(true);
    expect(p.missing).toEqual([]);
    expect(p.lines.find((l) => l.key === "EXTRA_DOORS")?.amount).toBe(0);
  });

  it("charges extra doors beyond the first", () => {
    const p = computeCabinPrice({
      basePrice: 80000,
      extraDoorPrice: 15000,
      materials,
      design: { ...design, doors: 2 },
    });
    expect(p.lines.find((l) => l.key === "EXTRA_DOORS")).toMatchObject({ qty: 1, amount: 15000 });
    expect(p.lines.find((l) => l.key === "DOOR")).toMatchObject({ qty: 2, amount: 36000 });
  });

  it("lists chosen materials with no price or not offered", () => {
    const list = materials.map((m) => (m.id === "led" ? { ...m, offered: false } : m));
    const p = computeCabinPrice({
      basePrice: 80000,
      extraDoorPrice: 0,
      materials: list,
      design: { ...design, materials: { ...design.materials, FLOOR: "granite" } },
    });
    expect(p.missing).toEqual([
      { materialId: "granite", group: "FLOOR", reason: "NO_PRICE" },
      { materialId: "led", group: "CEILING", reason: "NOT_OFFERED" },
    ]);
    expect(p.complete).toBe(false);
    expect(p.total).toBe(80000 + 33000 + 18000);
  });

  it("is incomplete without a base price", () => {
    const p = computeCabinPrice({ basePrice: null, extraDoorPrice: null, materials, design });
    expect(p.complete).toBe(false);
  });
});

describe("deposit settlement", () => {
  it("computes deposit and net after commission", () => {
    expect(depositFor(100000, 0.3)).toBe(30000);
    expect(settleDeposit(30000, 0.1)).toEqual({ deposit: 30000, commission: 3000, net: 27000 });
  });
});
