import { orderPaymentLabelAr, paymentMethodLabelAr } from "./payment-method-label";

describe("orderPaymentLabelAr", () => {
  it("names a FULL bank transfer", () => {
    expect(orderPaymentLabelAr({ paymentMethod: "BANK_TRANSFER", depositPercent: 1 })).toBe("تحويل بنكي — كامل المبلغ");
  });
  it("names a DEPOSIT bank transfer with its percent and the balance at the door", () => {
    expect(orderPaymentLabelAr({ paymentMethod: "BANK_TRANSFER", depositPercent: "0.2500" })).toBe(
      "تحويل بنكي — عربون 25%، والباقي عند الاستلام",
    );
  });
  it("falls back to the plain method label for historical and unknown methods", () => {
    expect(orderPaymentLabelAr({ paymentMethod: "CASH_ON_DELIVERY" })).toBe(paymentMethodLabelAr("CASH_ON_DELIVERY"));
    expect(orderPaymentLabelAr({ paymentMethod: "BANK_TRANSFER", depositPercent: 0 })).toBe("تحويل بنكي");
    expect(orderPaymentLabelAr({ paymentMethod: null })).toBe("غير محدد");
  });
  it("names a FULL bank transfer waived by an admin as cash at delivery", () => {
    expect(
      orderPaymentLabelAr({ paymentMethod: "BANK_TRANSFER", depositPercent: 1, depositStatus: "WAIVED" }),
    ).toBe("تحويل بنكي — تم الإعفاء، الدفع كاش عند الاستلام");
  });
});
