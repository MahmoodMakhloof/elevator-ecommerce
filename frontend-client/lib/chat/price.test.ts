import { describe, expect, it } from "vitest";
import { displayablePrice } from "./price";

describe("displayablePrice", () => {
  it("returns a real positive price", () => {
    expect(displayablePrice(1200)).toBe(1200);
    expect(displayablePrice(99.5)).toBe(99.5);
    expect(displayablePrice("350")).toBe(350);
  });

  it("returns null for an unpriced part (no supplier offer)", () => {
    for (const bad of [0, -5, null, undefined, NaN, Infinity, "abc", "", "0"]) {
      expect(displayablePrice(bad)).toBeNull();
    }
  });
});
