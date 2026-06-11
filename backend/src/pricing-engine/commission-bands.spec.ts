import {
  CommissionBand,
  DEFAULT_COMMISSION_BANDS,
  calculateBandedCommission,
  parseCommissionBands,
  validateCommissionBands,
} from "./commission-bands";

describe("calculateBandedCommission", () => {
  const bands = DEFAULT_COMMISSION_BANDS; // 5% to 25k, 3% to 100k, 1.5% above

  it("applies the first band rate fully inside the first bracket", () => {
    expect(calculateBandedCommission(10000, bands)).toBe(500); // 10000 × 5%
    expect(calculateBandedCommission(25000, bands)).toBe(1250); // exactly at boundary
  });

  it("applies marginal rates across brackets (not flat)", () => {
    // 25000×5% + 25000×3% = 1250 + 750
    expect(calculateBandedCommission(50000, bands)).toBe(2000);
    // 25000×5% + 75000×3% = 1250 + 2250
    expect(calculateBandedCommission(100000, bands)).toBe(3500);
  });

  it("uses the open-ended last band for large amounts", () => {
    // 1250 + 2250 + 200000×1.5% = 6500
    expect(calculateBandedCommission(300000, bands)).toBe(6500);
    // 1250 + 2250 + 400000×1.5% = 9500
    expect(calculateBandedCommission(500000, bands)).toBe(9500);
  });

  it("keeps effective rate degressive (higher price → lower %, but higher absolute)", () => {
    const small = calculateBandedCommission(20000, bands);
    const large = calculateBandedCommission(400000, bands);
    expect(small / 20000).toBeGreaterThan(large / 400000); // effective % decreases
    expect(large).toBeGreaterThan(small); // absolute revenue still grows
  });

  it("returns 0 for zero, negative, or non-finite prices", () => {
    expect(calculateBandedCommission(0, bands)).toBe(0);
    expect(calculateBandedCommission(-100, bands)).toBe(0);
    expect(calculateBandedCommission(NaN, bands)).toBe(0);
  });

  it("works with a single open-ended band (flat percentage)", () => {
    const flat: CommissionBand[] = [{ upTo: null, rate: 0.04 }];
    expect(calculateBandedCommission(50000, flat)).toBe(2000);
  });
});

describe("validateCommissionBands", () => {
  it("accepts the default bands", () => {
    expect(validateCommissionBands(DEFAULT_COMMISSION_BANDS)).toBeNull();
  });

  it("rejects empty or non-array input", () => {
    expect(validateCommissionBands([])).toBeTruthy();
    expect(validateCommissionBands("nope")).toBeTruthy();
    expect(validateCommissionBands(null)).toBeTruthy();
  });

  it("requires the last band to be open-ended", () => {
    expect(
      validateCommissionBands([
        { upTo: 25000, rate: 0.05 },
        { upTo: 100000, rate: 0.03 },
      ])
    ).toContain("last band");
  });

  it("requires strictly ascending upTo values", () => {
    expect(
      validateCommissionBands([
        { upTo: 100000, rate: 0.05 },
        { upTo: 25000, rate: 0.03 },
        { upTo: null, rate: 0.015 },
      ])
    ).toContain("greater than");
  });

  it("requires rates as fractions in [0, 1]", () => {
    expect(
      validateCommissionBands([
        { upTo: 25000, rate: 5 }, // percent points instead of fraction
        { upTo: null, rate: 0.015 },
      ])
    ).toContain("between 0 and 1");
  });
});

describe("parseCommissionBands", () => {
  it("parses a valid JSON value", () => {
    const raw = JSON.stringify(DEFAULT_COMMISSION_BANDS);
    expect(parseCommissionBands(raw)).toEqual(DEFAULT_COMMISSION_BANDS);
  });

  it("returns null for missing, blank, malformed, or invalid values", () => {
    expect(parseCommissionBands(undefined)).toBeNull();
    expect(parseCommissionBands("")).toBeNull();
    expect(parseCommissionBands("{not json")).toBeNull();
    expect(parseCommissionBands(JSON.stringify([{ upTo: 1, rate: 9 }]))).toBeNull();
  });
});
