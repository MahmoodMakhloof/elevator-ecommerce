import { round2, splitVatInclusive, VAT_PERCENTAGE, toNumber, scaleToTarget } from "./money.util";

describe("round2", () => {
  it("rounds to two decimals", () => {
    expect(toNumber(round2(122.8341))).toBe(122.83);
    expect(toNumber(round2(122.835))).toBe(122.84);
    expect(toNumber(round2(1000))).toBe(1000);
  });
  it("rounds to 2 decimals", () => {
    expect(toNumber(round2(1.005))).toBe(1.01);
    expect(toNumber(round2(0.1 + 0.2))).toBe(0.3);
    expect(toNumber(round2(-50.555))).toBe(-50.56);
  });
  it("leaves clean values unchanged", () => {
    expect(toNumber(round2(100))).toBe(100);
    expect(toNumber(round2(-0))).toBe(0);
  });
});

describe("splitVatInclusive", () => {
  it("backs 14% VAT out of a VAT-inclusive total (1140 -> 1000 + 140)", () => {
    const { subtotal, vatAmount, total } = splitVatInclusive(1140, 14);
    expect(toNumber(total)).toBe(1140);
    expect(toNumber(vatAmount)).toBe(140);
    expect(toNumber(subtotal)).toBe(1000);
  });

  it("never changes the gross total the customer paid", () => {
    const { total } = splitVatInclusive(1234.56, 14);
    expect(toNumber(total)).toBe(1234.56);
  });

  it("always reconciles: subtotal + vatAmount === total", () => {
    for (const gross of [999.99, 1, 0.07, 4575, 33333.33]) {
      const { subtotal, vatAmount, total } = splitVatInclusive(gross, 14);
      expect(toNumber(round2(subtotal.plus(vatAmount)))).toBe(toNumber(total));
    }
  });

  it("treats a zero total as all-zero", () => {
    expect(splitVatInclusive(0, 14)).toEqual({
      subtotal: expect.anything(),
      vatAmount: expect.anything(),
      total: expect.anything(),
    });
    const { subtotal, vatAmount, total } = splitVatInclusive(0, 14);
    expect(toNumber(subtotal)).toBe(0);
    expect(toNumber(vatAmount)).toBe(0);
    expect(toNumber(total)).toBe(0);
  });

  it("returns no VAT when the rate is 0", () => {
    const { subtotal, vatAmount, total } = splitVatInclusive(500, 0);
    expect(toNumber(vatAmount)).toBe(0);
    expect(toNumber(subtotal)).toBe(500);
    expect(toNumber(total)).toBe(500);
  });

  it("defaults to the Egypt VAT rate (14%)", () => {
    expect(VAT_PERCENTAGE).toBe(14);
    const { vatAmount } = splitVatInclusive(1140);
    expect(toNumber(vatAmount)).toBe(140);
  });
});

describe("scaleToTarget", () => {
  it("scales lines proportionally when the target differs from their sum", () => {
    // A published quote (500) above the offer's own markup total (400):
    // every line scales by the same 1.25 ratio.
    const result = scaleToTarget([250, 150], 500).map(toNumber);
    expect(result).toEqual([312.5, 187.5]);
    expect(result[0] + result[1]).toBe(500);
  });

  it("leaves lines unchanged when the target equals their sum", () => {
    const result = scaleToTarget([100, 200, 200], 500).map(toNumber);
    expect(result).toEqual([100, 200, 200]);
  });

  it("puts the rounding remainder on the last line, not spread across all of them", () => {
    // 100/3 = 33.333... -> each line rounds to 33.33, but three of those
    // only sum to 99.99, one cent short of the 100 target.
    const result = scaleToTarget([100, 100, 100], 100).map(toNumber);
    expect(result).toEqual([33.33, 33.33, 33.34]);
    expect(result[0] + result[1] + result[2]).toBe(100);
  });

  it("gives a single line the exact target, no scaling ambiguity", () => {
    const result = scaleToTarget([80], 123.45).map(toNumber);
    expect(result).toEqual([123.45]);
  });

  it("always sums to exactly the (rounded) target, never a cent off", () => {
    const cases: Array<[number[], number]> = [
      [[1, 1, 1, 1, 1, 1, 1], 10],
      [[33.33, 33.33, 33.34], 77.77],
      [[1000, 1], 999.99],
    ];
    for (const [amounts, target] of cases) {
      const result = scaleToTarget(amounts, target);
      const total = result.reduce((acc, v) => acc + toNumber(v), 0);
      expect(Math.round(total * 100) / 100).toBe(Math.round(target * 100) / 100);
    }
  });

  it("throws on an empty line list", () => {
    expect(() => scaleToTarget([], 100)).toThrow(/must not be empty/);
  });

  it("throws when the lines sum to zero or less", () => {
    expect(() => scaleToTarget([0, 0], 100)).toThrow(/positive/);
    expect(() => scaleToTarget([-5, 2], 100)).toThrow(/positive/);
  });
});
