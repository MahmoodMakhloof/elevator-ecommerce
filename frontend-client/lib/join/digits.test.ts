import { describe, expect, it } from "vitest";
import {
  isEgyptianMobile,
  normalizeEgyptianPhone,
  parseTypedNumber,
  toLatinDigits,
} from "./digits";

describe("toLatinDigits", () => {
  it("converts Arabic-Indic and Persian digits", () => {
    expect(toLatinDigits("٠١٢٣٤٥٦٧٨٩")).toBe("0123456789");
    expect(toLatinDigits("۰۱۲۳۴۵۶۷۸۹")).toBe("0123456789");
    expect(toLatinDigits("abc 12")).toBe("abc 12");
  });
});

describe("normalizeEgyptianPhone", () => {
  it("keeps a plain local mobile", () => {
    expect(normalizeEgyptianPhone("01012345678")).toBe("01012345678");
  });

  it("converts Arabic digits and strips spaces and dashes", () => {
    expect(normalizeEgyptianPhone("٠١٠ ١٢٣٤-٥٦٧٨")).toBe("01012345678");
    expect(normalizeEgyptianPhone(" 0115 - 123 - 4567 ")).toBe("01151234567");
  });

  it("replaces +20 / 0020 / 20 with 0", () => {
    expect(normalizeEgyptianPhone("+20 101 234 5678")).toBe("01012345678");
    expect(normalizeEgyptianPhone("00201234567890")).toBe("01234567890");
    expect(normalizeEgyptianPhone("201551234567")).toBe("01551234567");
    expect(normalizeEgyptianPhone("+٢٠١٢٣٤٥٦٧٨٩٠")).toBe("01234567890");
  });

  it("drops a doubled trunk zero after the country code", () => {
    expect(normalizeEgyptianPhone("+20 010 1234 5678")).toBe("01012345678");
  });

  it("returns the cleaned value even when invalid", () => {
    expect(normalizeEgyptianPhone("0221234567")).toBe("0221234567");
  });
});

describe("isEgyptianMobile", () => {
  it("accepts 010/011/012/015 mobiles", () => {
    for (const p of ["01012345678", "01112345678", "01212345678", "01512345678"]) {
      expect(isEgyptianMobile(p)).toBe(true);
    }
  });

  it("rejects landlines, wrong prefixes and wrong lengths", () => {
    expect(isEgyptianMobile("0221234567")).toBe(false);
    expect(isEgyptianMobile("01312345678")).toBe(false);
    expect(isEgyptianMobile("0101234567")).toBe(false);
    expect(isEgyptianMobile("")).toBe(false);
  });
});

describe("parseTypedNumber", () => {
  it("parses Latin and Arabic digits", () => {
    expect(parseTypedNumber("1450")).toBe(1450);
    expect(parseTypedNumber("١٤٥٠")).toBe(1450);
    expect(parseTypedNumber("۲۰")).toBe(20);
  });

  it("handles thousands and decimal separators", () => {
    expect(parseTypedNumber("8,500")).toBe(8500);
    expect(parseTypedNumber("٨٬٥٠٠")).toBe(8500);
    expect(parseTypedNumber("١٢٫٥")).toBe(12.5);
  });

  it("returns null for empty, negative or non-numeric input", () => {
    expect(parseTypedNumber("")).toBeNull();
    expect(parseTypedNumber("  ")).toBeNull();
    expect(parseTypedNumber("-5")).toBeNull();
    expect(parseTypedNumber("12a")).toBeNull();
  });
});
