import { test } from "node:test";
import assert from "node:assert/strict";
import { depositTag, isFullTransfer, orderPaymentLabelAr, waiveWarning } from "../payment-label";

test("isFullTransfer: depositPercent >= 1 is FULL, anything else is a partial deposit", () => {
  assert.equal(isFullTransfer(1), true);
  assert.equal(isFullTransfer("1.0000"), true);
  assert.equal(isFullTransfer(0.25), false);
  assert.equal(isFullTransfer(0), false);
  assert.equal(isFullTransfer(null), false);
  assert.equal(isFullTransfer(undefined), false);
});

test("depositTag: full transfer vs a percent deposit, for the order-deposits queue", () => {
  assert.equal(depositTag({ depositPercent: 1 }), "تحويل كامل");
  assert.equal(depositTag({ depositPercent: 0.25 }), "عربون 25%");
  assert.equal(depositTag({ depositPercent: "0.3000" }), "عربون 30%");
});

test("waiveWarning: only a FULL order warns that the courier collects everything in cash", () => {
  assert.equal(
    waiveWarning({ depositPercent: 1 }),
    "الإعفاء هنا يعني أن المندوب سيحصّل المبلغ كله نقدًا عند الاستلام",
  );
  assert.equal(waiveWarning({ depositPercent: 0.25 }), null);
});

test("orderPaymentLabelAr: FULL, DEPOSIT, waived-FULL and historical COD", () => {
  assert.equal(orderPaymentLabelAr({ paymentMethod: "BANK_TRANSFER", depositPercent: 1 }), "تحويل بنكي — كامل المبلغ");
  assert.equal(
    orderPaymentLabelAr({ paymentMethod: "BANK_TRANSFER", depositPercent: 0.25 }),
    "تحويل بنكي — عربون 25%، والباقي عند الاستلام",
  );
  assert.equal(
    orderPaymentLabelAr({ paymentMethod: "BANK_TRANSFER", depositPercent: 1, depositStatus: "WAIVED" }),
    "تحويل بنكي — تم الإعفاء، الدفع نقدًا عند الاستلام",
  );
  assert.equal(orderPaymentLabelAr({ paymentMethod: "CASH_ON_DELIVERY" }), "الدفع عند الاستلام");
  assert.equal(orderPaymentLabelAr({ paymentMethod: null }), "غير محدد");
});
