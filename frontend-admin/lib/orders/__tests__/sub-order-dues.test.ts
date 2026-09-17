import { test } from "node:test";
import assert from "node:assert/strict";
import { orderPlatformDues, subOrderPlatformDues } from "../sub-order-dues";

test("dues fall back to the margin when the legacy column was never filled", () => {
  // The exact shape that made the header read 0: accrual sets commissionAccrued
  // and writes a CommissionRecord, but leaves commissionAmount null.
  assert.equal(subOrderPlatformDues({ commissionAmount: null, adminMargin: 300 }), 300);
  assert.equal(subOrderPlatformDues({ adminMargin: "300.0000" }), 300);
});

test("an older row that really carries a commission still wins", () => {
  assert.equal(subOrderPlatformDues({ commissionAmount: 120, adminMargin: 300 }), 120);
});

test("missing or unusable values are zero, never NaN", () => {
  assert.equal(subOrderPlatformDues(null), 0);
  assert.equal(subOrderPlatformDues({}), 0);
  assert.equal(subOrderPlatformDues({ adminMargin: "abc" }), 0);
  assert.equal(subOrderPlatformDues({ commissionAmount: 0, adminMargin: 0 }), 0);
});

test("the order total is exactly the sum of its sub-order cards", () => {
  const subOrders = [
    { commissionAmount: null, adminMargin: "300" },
    { commissionAmount: null, adminMargin: 150 },
    { commissionAmount: null, adminMargin: null },
  ];
  assert.equal(orderPlatformDues(subOrders), 450);
  assert.equal(
    orderPlatformDues(subOrders),
    subOrders.reduce((sum, so) => sum + subOrderPlatformDues(so), 0),
  );
  assert.equal(orderPlatformDues(undefined), 0);
});
