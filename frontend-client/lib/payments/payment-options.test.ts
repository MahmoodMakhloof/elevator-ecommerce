import { describe, expect, it } from "vitest";
import { apiErrorMessage, orderPaymentLabel, transferAmounts } from "./payment-options";

describe("transferAmounts", () => {
  it("quotes the deposit in whole pounds, like the server", () => {
    expect(transferAmounts(10050, 0.25)).toEqual({ full: 10050, deposit: 2513, balance: 7537 });
  });
  it("has no deposit when deposits are off", () => {
    expect(transferAmounts(10000, 0)).toEqual({ full: 10000, deposit: 0, balance: 10000 });
  });
  it("never quotes a deposit of 100%", () => {
    expect(transferAmounts(10000, 1).deposit).toBe(9900);
  });
});

describe("orderPaymentLabel", () => {
  it("labels FULL and DEPOSIT transfers in Arabic and English", () => {
    expect(orderPaymentLabel({ paymentMethod: "BANK_TRANSFER", depositPercent: 1 }, "ar")).toBe("تحويل بنكي — كامل المبلغ");
    expect(orderPaymentLabel({ paymentMethod: "BANK_TRANSFER", depositPercent: "0.2500" }, "ar")).toBe(
      "تحويل بنكي — عربون 25%، والباقي عند الاستلام",
    );
    expect(orderPaymentLabel({ paymentMethod: "BANK_TRANSFER", depositPercent: 0.25 }, "en")).toBe(
      "Bank transfer — 25% deposit, balance on delivery",
    );
  });
  it("returns null for anything else so the caller falls back to the generic label", () => {
    expect(orderPaymentLabel({ paymentMethod: "CASH_ON_DELIVERY" }, "ar")).toBeNull();
    expect(orderPaymentLabel({ paymentMethod: "BANK_TRANSFER", depositPercent: 0 }, "ar")).toBeNull();
  });
  it("names a FULL transfer waived by an admin as cash at the door", () => {
    expect(
      orderPaymentLabel({ paymentMethod: "BANK_TRANSFER", depositPercent: 1, depositStatus: "WAIVED" }, "ar"),
    ).toBe("تحويل بنكي — تم الإعفاء، الدفع كاش عند الاستلام");
    expect(
      orderPaymentLabel({ paymentMethod: "BANK_TRANSFER", depositPercent: 1, depositStatus: "WAIVED" }, "en"),
    ).toBe("Bank transfer — waived, cash on delivery");
  });
});

describe("apiErrorMessage", () => {
  it("joins a class-validator array of messages instead of rendering [object]", () => {
    expect(apiErrorMessage({ message: ["الاسم مطلوب", "الهاتف غير صحيح"] }, "fallback")).toBe(
      "الاسم مطلوب، الهاتف غير صحيح",
    );
  });
  it("passes a plain string message through unchanged", () => {
    expect(apiErrorMessage({ message: "الطلب غير صالح" }, "fallback")).toBe("الطلب غير صالح");
  });
  it("falls back when there is no message", () => {
    expect(apiErrorMessage(undefined, "fallback")).toBe("fallback");
    expect(apiErrorMessage({}, "fallback")).toBe("fallback");
    expect(apiErrorMessage({ message: [] }, "fallback")).toBe("fallback");
  });
});
