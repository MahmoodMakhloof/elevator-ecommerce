import { describe, expect, it } from "vitest";
import { formatCreditAmount } from "./utils";

describe("formatCreditAmount", () => {
  it("puts the plus sign inside the Arabic amount, before the digits", () => {
    const s = formatCreditAmount(500, "ar");
    expect(s).toContain("+");
    expect(s.indexOf("+")).toBeLessThan(s.indexOf("٥٠٠"));
    expect(s.indexOf("٥٠٠")).toBeLessThan(s.indexOf("ج.م"));
  });

  it("reads +EGP 500 in English", () => {
    expect(formatCreditAmount(500, "en").replace(/\s/g, " ")).toBe("+EGP 500");
  });

  it("never shows a minus for a credit", () => {
    expect(formatCreditAmount(-500, "en").replace(/\s/g, " ")).toBe("+EGP 500");
  });
});
