import {
  COLLECTS_CASH_ORDER_WHERE,
  amountDueOnDelivery,
  collectsCashOnDelivery,
  settlesOnDelivery,
} from "./order-payment.util";

describe("collectsCashOnDelivery", () => {
  it("is true for a historical COD order", () => {
    expect(collectsCashOnDelivery({ paymentMethod: "CASH_ON_DELIVERY" })).toBe(true);
  });
  it("is true for a bank-transfer DEPOSIT order (balance collected at the door)", () => {
    expect(collectsCashOnDelivery({ paymentMethod: "BANK_TRANSFER", depositPercent: 0.25 })).toBe(true);
    expect(collectsCashOnDelivery({ paymentMethod: "BANK_TRANSFER", depositPercent: "0.2500" })).toBe(true);
  });
  it("is false for a FULL bank transfer", () => {
    expect(collectsCashOnDelivery({ paymentMethod: "BANK_TRANSFER", depositPercent: 1 })).toBe(false);
  });
  it("is false for a bank transfer with no recorded percent and for gateway methods", () => {
    expect(collectsCashOnDelivery({ paymentMethod: "BANK_TRANSFER", depositPercent: 0 })).toBe(false);
    expect(collectsCashOnDelivery({ paymentMethod: "CARD" })).toBe(false);
    expect(collectsCashOnDelivery({ paymentMethod: null })).toBe(false);
  });
  it("is true for a FULL bank transfer waived by an admin (the courier collects the lot)", () => {
    expect(
      collectsCashOnDelivery({ paymentMethod: "BANK_TRANSFER", depositPercent: 1, depositStatus: "WAIVED" }),
    ).toBe(true);
  });
  it("is false for a FULL bank transfer confirmed (not waived)", () => {
    expect(
      collectsCashOnDelivery({ paymentMethod: "BANK_TRANSFER", depositPercent: 1, depositStatus: "CONFIRMED" }),
    ).toBe(false);
  });
  it("has a Prisma filter that says the same thing", () => {
    expect(COLLECTS_CASH_ORDER_WHERE).toEqual({
      OR: [
        { paymentMethod: "CASH_ON_DELIVERY" },
        { paymentMethod: "BANK_TRANSFER", depositPercent: { gt: 0, lt: 1 } },
        { paymentMethod: "BANK_TRANSFER", depositStatus: "WAIVED" },
      ],
    });
  });
});

describe("settlesOnDelivery", () => {
  it("settles a confirmed DEPOSIT order on delivery", () => {
    expect(
      settlesOnDelivery({ paymentMethod: "BANK_TRANSFER", depositPercent: 0.25, depositStatus: "CONFIRMED", paymentStatus: "PENDING" }),
    ).toBe(true);
  });
  it("settles a historical COD order on delivery", () => {
    expect(settlesOnDelivery({ paymentMethod: "CASH_ON_DELIVERY", paymentStatus: "PENDING" })).toBe(true);
  });
  it("settles a waived FULL order on delivery (the courier collected it)", () => {
    expect(
      settlesOnDelivery({ paymentMethod: "BANK_TRANSFER", depositPercent: 1, depositStatus: "WAIVED", paymentStatus: "PENDING" }),
    ).toBe(true);
  });
  it("leaves an already-paid order alone", () => {
    expect(
      settlesOnDelivery({ paymentMethod: "BANK_TRANSFER", depositPercent: 1, depositStatus: "CONFIRMED", paymentStatus: "PAID" }),
    ).toBe(false);
  });
});

describe("amountDueOnDelivery", () => {
  it("is total minus the confirmed deposit for a DEPOSIT order", () => {
    expect(
      amountDueOnDelivery({
        paymentMethod: "BANK_TRANSFER", depositPercent: 0.25, depositStatus: "CONFIRMED",
        depositAmount: 2500, paymentStatus: "PENDING", total: 10050,
      }).toNumber(),
    ).toBe(7550);
  });
  it("ignores a deposit that has not been confirmed", () => {
    expect(
      amountDueOnDelivery({
        paymentMethod: "BANK_TRANSFER", depositPercent: 0.25, depositStatus: "RECEIPT_SUBMITTED",
        depositAmount: 2500, paymentStatus: "PENDING", total: 10000,
      }).toNumber(),
    ).toBe(10000);
  });
  it("is 0 for a FULL order already marked PAID, even if shipping moved the total", () => {
    expect(
      amountDueOnDelivery({
        paymentMethod: "BANK_TRANSFER", depositPercent: 1, depositStatus: "CONFIRMED",
        depositAmount: 10000, paymentStatus: "PAID", total: 10040,
      }).toNumber(),
    ).toBe(0);
  });
  it("is the whole total for a historical COD order", () => {
    expect(amountDueOnDelivery({ paymentMethod: "CASH_ON_DELIVERY", paymentStatus: "PENDING", total: 900 }).toNumber()).toBe(900);
  });
  it("is the whole total for a FULL bank transfer waived and marked PAID (the courier collected it)", () => {
    expect(
      amountDueOnDelivery({
        paymentMethod: "BANK_TRANSFER", depositPercent: 1, depositStatus: "WAIVED",
        paymentStatus: "PAID", total: 1000,
      }).toNumber(),
    ).toBe(1000);
  });
});
