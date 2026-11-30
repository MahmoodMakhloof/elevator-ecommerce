import { effectiveSupplierPrice, hasProPrice, normalizeProPrice } from "./pro-pricing";

describe("pro pricing helpers", () => {
  it("counts a pro price only when it is a real discount", () => {
    expect(hasProPrice({ supplierPrice: 1000, proPrice: 900 })).toBe(true);
    expect(hasProPrice({ supplierPrice: 1000, proPrice: null })).toBe(false);
    expect(hasProPrice({ supplierPrice: 1000 })).toBe(false);
    expect(hasProPrice({ supplierPrice: 1000, proPrice: 1000 })).toBe(false);
    expect(hasProPrice({ supplierPrice: 1000, proPrice: 1200 })).toBe(false);
    expect(hasProPrice({ supplierPrice: 1000, proPrice: 0 })).toBe(false);
  });

  it("pays the pro price only on pro orders", () => {
    const l = { supplierPrice: 1000, proPrice: 900 };
    expect(effectiveSupplierPrice(l, true).toNumber()).toBe(900);
    expect(effectiveSupplierPrice(l, false).toNumber()).toBe(1000);
    // A stale pro price above the regular one is ignored.
    expect(effectiveSupplierPrice({ supplierPrice: 800, proPrice: 900 }, true).toNumber()).toBe(800);
  });

  it("validates what a trader sets", () => {
    expect(normalizeProPrice(null, 1000)).toBeNull();
    expect(normalizeProPrice(undefined, 1000)).toBeNull();
    expect(normalizeProPrice(950, 1000)!.toNumber()).toBe(950);
    expect(() => normalizeProPrice(0, 1000)).toThrow("greater than zero");
    expect(() => normalizeProPrice(-5, 1000)).toThrow("greater than zero");
    expect(() => normalizeProPrice(1000, 1000)).toThrow("lower than the regular price");
  });
});
