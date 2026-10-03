import { leadingNumber, matchSpec, normalizeAr } from "./spec-match";

describe("spec-match", () => {
  describe("normalizeAr", () => {
    it("unifies alef/yaa/taa-marbuta forms, digits and spaces", () => {
      expect(normalizeAr("  إيطالي  ")).toBe(normalizeAr("ايطالى"));
      expect(normalizeAr("١٠  حصان")).toBe("10 حصان");
      expect(normalizeAr("مرنة")).toBe(normalizeAr("مرنه"));
    });
  });

  describe("leadingNumber", () => {
    it("parses the first number including decimals and Arabic digits", () => {
      expect(leadingNumber("7.5 حصان")).toBe(7.5);
      expect(leadingNumber("١٠ حصان")).toBe(10);
      expect(leadingNumber("حصان")).toBeNull();
    });
  });

  describe("matchSpec", () => {
    const specs = { "المنشأ": "إيطالي", "القدرة": "10 حصان", "العرض": "80 سم" };

    it("eq matches normalised text", () => {
      expect(matchSpec(specs, { key: "المنشأ", op: "eq", value: "ايطالي" })).toBe(true);
      expect(matchSpec(specs, { key: "المنشأ", op: "eq", value: "تركي" })).toBe(false);
    });

    it("eq on a number compares the leading number", () => {
      expect(matchSpec(specs, { key: "العرض", op: "eq", value: 80 })).toBe(true);
      expect(matchSpec(specs, { key: "العرض", op: "eq", value: 70 })).toBe(false);
    });

    it("in matches any listed value", () => {
      expect(matchSpec(specs, { key: "المنشأ", op: "in", value: ["تركي", "إيطالي"] })).toBe(true);
    });

    it("gte/lte compare numerically and respect unit", () => {
      expect(matchSpec(specs, { key: "القدرة", op: "gte", value: 7.5, unit: "حصان" })).toBe(true);
      expect(matchSpec(specs, { key: "القدرة", op: "gte", value: 12, unit: "حصان" })).toBe(false);
      expect(matchSpec(specs, { key: "القدرة", op: "lte", value: 10 })).toBe(true);
    });

    it("never lets a kW rating satisfy a horsepower rule", () => {
      const inverter = { "القدرة": "11 كيلو وات" };
      expect(matchSpec(inverter, { key: "القدرة", op: "gte", value: 7.5, unit: "حصان" })).toBe(false);
    });

    it("compares Arabic-Indic digits numerically", () => {
      expect(matchSpec({ "القدرة": "١٢ حصان" }, { key: "القدرة", op: "gte", value: 10, unit: "حصان" })).toBe(true);
    });

    it("missing key or missing specs fails", () => {
      expect(matchSpec(specs, { key: "الحمولة", op: "eq", value: "630 كجم" })).toBe(false);
      expect(matchSpec(null, { key: "المنشأ", op: "eq", value: "إيطالي" })).toBe(false);
    });

    it("undefined value is a wildcard that only requires the key", () => {
      expect(matchSpec(specs, { key: "القدرة", op: "gte", value: undefined })).toBe(true);
      expect(matchSpec(specs, { key: "الحمولة", op: "gte", value: undefined })).toBe(false);
    });

    it("null value (e.g. origin with no Arabic mapping) matches nothing", () => {
      expect(matchSpec(specs, { key: "المنشأ", op: "eq", value: null })).toBe(false);
    });
  });
});
