import { describe, expect, it } from "vitest";
import { formatCreditAmount, localDay } from "./utils";

describe("localDay", () => {
  it("is the day on this clock, not in UTC", () => {
    expect(localDay(new Date(2026, 11, 24, 0, 30))).toBe("2026-12-24");
    expect(localDay(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
  });
});

describe("formatCreditAmount", () => {
  it("puts the plus sign inside the Arabic amount, before the digits", () => {
    const s = formatCreditAmount(500, "ar");
    expect(s).toContain("+");
    expect(s.indexOf("+")).toBeLessThan(s.indexOf("500"));
    expect(s.indexOf("500")).toBeLessThan(s.indexOf("ج.م"));
  });

  it("reads +EGP 500 in English", () => {
    expect(formatCreditAmount(500, "en").replace(/\s/g, " ")).toBe("+EGP 500");
  });

  it("never shows a minus for a credit", () => {
    expect(formatCreditAmount(-500, "en").replace(/\s/g, " ")).toBe("+EGP 500");
  });
});
