import { test } from "node:test";
import assert from "node:assert/strict";
import { draftFrom, draftTotals, parseAmount, toSendQuoteInput, type DraftLine } from "../index";

const line = (over: Partial<DraftLine> = {}): DraftLine => ({
  id: "l1", quantity: 2, unitPrice: "", unitCost: "", sourceNote: "", ...over,
});
const terms = { shipping: "150", deliveryDays: "3", validDays: "", customerNote: " شامل التركيب ", adminNotes: "" };

test("amounts accept separators and Arabic digits", () => {
  assert.equal(parseAmount("1,250.5"), 1250.5);
  assert.equal(parseAmount("١٢٥٠"), 1250);
  assert.equal(parseAmount(" "), null);
  assert.equal(parseAmount("-5"), null);
  assert.equal(parseAmount("abc"), null);
});

test("draft totals: exact cents, margin over known cost, missing count", () => {
  const t = draftTotals(
    [line({ unitPrice: "0.1", unitCost: "0.05", quantity: 3 }), line({ id: "l2", quantity: 1, unitPrice: "1000" })],
    "150.25",
  );
  assert.equal(t.subtotal, 1000.3);
  assert.equal(t.total, 1150.55);
  assert.equal(t.complete, true);
  assert.equal(t.cost, 0.15);
  assert.ok(Math.abs((t.marginPercent ?? 0) - 100) < 1e-9);

  const partial = draftTotals([line({ unitPrice: "100" }), line({ id: "l2" })], "");
  assert.equal(partial.complete, false);
  assert.equal(partial.missing, 1);
  assert.equal(partial.marginPercent, null);
});

test("the send body needs a price on every line", () => {
  assert.equal(toSendQuoteInput([line({ unitPrice: "100" }), line({ id: "l2" })], terms), null);
  assert.equal(toSendQuoteInput([line({ unitPrice: "0" })], terms), null);
  assert.deepEqual(
    toSendQuoteInput([line({ unitPrice: "1,200", unitCost: "900", sourceNote: " مخزن العباسية " })], terms),
    {
      lines: [{ id: "l1", unitPrice: 1200, unitCost: 900, sourceNote: "مخزن العباسية" }],
      shippingFee: 150,
      deliveryDays: 3,
      validDays: undefined,
      customerNote: "شامل التركيب",
      adminNotes: undefined,
    },
  );
});

test("a saved quote prefills the draft", () => {
  const d = draftFrom({
    items: [{ id: "l1", itemId: null, itemName: "x", itemNameAr: null, image: null, quantity: 4, unitCost: 90, unitPrice: 120, sourceNote: null }],
  });
  assert.deepEqual(d, [{ id: "l1", quantity: 4, unitPrice: "120", unitCost: "90", sourceNote: "" }]);
});
