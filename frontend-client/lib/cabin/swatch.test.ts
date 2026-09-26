import { describe, expect, it } from "vitest";
import { swatchColor } from "./swatch";

describe("swatchColor", () => {
  it("prefers the data-driven colour when the option has appearance specs", () => {
    expect(
      swatchColor({ code: "WOOD_X", name: "Anything", specs: { colorHex: "#123456", finish: "PAINT" } }),
    ).toBe("#123456");
  });

  it("falls back to the keyword heuristic when there are no appearance specs", () => {
    expect(swatchColor({ name: "Walnut veneer" })).toBe("#5b3a21");
  });

  it("handles a null/undefined option", () => {
    expect(swatchColor(null)).toBe("#d4d8dd");
    expect(swatchColor(undefined)).toBe("#d4d8dd");
  });
});
