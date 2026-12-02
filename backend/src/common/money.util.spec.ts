import { round2, splitVatInclusive, VAT_PERCENTAGE, toNumber } from "./money.util";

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

