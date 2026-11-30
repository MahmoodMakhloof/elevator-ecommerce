import { describe, expect, it } from "vitest";
import { cartLinePro, cartProSavings, cartProType, priceScopeOf, proOf, withoutPro } from "./pro-price";

const proItem = { finalPrice: 1025, regularPrice: 1050, proDiscountType: "TECHNICIAN" as const };

describe("pro price helpers", () => {
  it("proOf only when the price really is lower", () => {
    expect(proOf(proItem)).toEqual({ regularPrice: 1050, type: "TECHNICIAN" });
    expect(proOf({ finalPrice: 1050, regularPrice: 1050, proDiscountType: "COMPANY" })).toBeNull();
    expect(proOf({ finalPrice: 0, regularPrice: 1050, proDiscountType: "COMPANY" })).toBeNull();
    expect(proOf({ finalPrice: 1000 })).toBeNull();
  });

  it("withoutPro restores the regular price (after sign-out)", () => {
    expect(withoutPro(proItem)).toEqual({ finalPrice: 1050, regularPrice: undefined, proDiscountType: undefined });
    const plain = { finalPrice: 10 };
    expect(withoutPro(plain)).toBe(plain);
  });

  it("cart savings: Σ (regular − pro) × qty over pro lines only", () => {
    const lines = [
      { price: 1025, quantity: 2, item: proItem },
      { price: 500, quantity: 1, item: { finalPrice: 500 } },
      { price: 90, quantity: 3, item: { finalPrice: 90, regularPrice: 100, proDiscountType: "TECHNICIAN" as const } },
    ];
    expect(cartProSavings(lines)).toBe(50 + 30);
    expect(cartProType(lines)).toBe("TECHNICIAN");
    expect(cartLinePro(lines[1])).toBeNull();
    expect(cartProSavings([])).toBe(0);
    expect(cartProType([lines[1]])).toBeNull();
  });

  it("price scope: verified pros only, per account", () => {
    expect(priceScopeOf(null)).toBeNull();
    expect(priceScopeOf({ id: "u1", proType: null })).toBeNull();
    expect(priceScopeOf({ id: "u1", proType: "COMPANY" })).toBe("u1:COMPANY");
    expect(priceScopeOf({ id: "u2", proType: "COMPANY" })).not.toBe(priceScopeOf({ id: "u1", proType: "COMPANY" }));
  });
});
