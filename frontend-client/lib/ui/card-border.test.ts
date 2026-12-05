import { describe, expect, it } from "vitest";
import { hasColouredBorder } from "./card-border";

describe("hasColouredBorder", () => {
  it("sees explicit border colours", () => {
    expect(hasColouredBorder("border-border")).toBe(true);
    expect(hasColouredBorder("p-4 border-2 border-action")).toBe(true);
    expect(hasColouredBorder("hover:border-primary/50")).toBe(true);
    expect(hasColouredBorder("border-dashed border-border-strong")).toBe(true);
    expect(hasColouredBorder("border-b-border")).toBe(true);
    expect(hasColouredBorder("border-[hsl(var(--action))]")).toBe(true);
  });
  it("ignores widths, styles, sides and transparent", () => {
    expect(hasColouredBorder(undefined)).toBe(false);
    expect(hasColouredBorder("p-4 rounded-xl")).toBe(false);
    expect(hasColouredBorder("border-2 border-dashed")).toBe(false);
    expect(hasColouredBorder("border-[1.5px] border-t border-transparent")).toBe(false);
    expect(hasColouredBorder("border-t-0 border-x-2")).toBe(false);
  });
});
