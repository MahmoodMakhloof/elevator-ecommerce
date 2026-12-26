import { test } from "node:test";
import assert from "node:assert/strict";
import { SUGGESTED, amountOf, daysAgoAr, daysSince, storedList, warningAr } from "../editor";
import { LIFT_CAPACITIES, LIFT_TIERS, emptyPriceList, liftPrice, liftWarnings, packageChoice, priceListOf } from "../price";

test("a money field reads digits as they are typed", () => {
  assert.equal(amountOf("530,000"), 530000);
  assert.equal(amountOf("٥٣٠٬٠٠٠ ج"), 530000);
  assert.equal(amountOf(" 12 500 "), 12500);
  assert.equal(amountOf(""), null);
  assert.equal(amountOf("abc"), null);
});

test("a stored list of today's version is read as it is; an older card is left to the server", () => {
  const stored = JSON.stringify({ version: 3, ...SUGGESTED, legacy: { items: [] } });
  assert.deepEqual(storedList(stored), SUGGESTED);
  assert.equal(storedList(JSON.stringify({ version: 2, items: [] })), null);
  for (const nothing of ["", null, "{oops", "null"]) assert.equal(storedList(nothing), null);
});

test("the list to start from prices every package and cabin, with nothing odd in it", () => {
  assert.deepEqual(liftWarnings(SUGGESTED), []);
  for (const tier of LIFT_TIERS)
    for (const capacity of LIFT_CAPACITIES) {
      const prices = [2, 5, SUGGESTED.maxFloors[capacity]].map((f) => liftPrice(SUGGESTED, packageChoice(SUGGESTED, tier, capacity, f)));
      assert.ok(prices.every((p) => p !== null && p > 0), `${tier} ${capacity}`);
    }
  assert.deepEqual(Object.keys(priceListOf(emptyPriceList())).sort(), Object.keys(SUGGESTED).sort());
});

test("every warning is said in words", () => {
  const odd = structuredClone(SUGGESTED);
  odd.packages.PREMIUM.prices["630"] = 100;
  odd.packages.ECONOMY.perFloor = null;
  odd.packages.STANDARD.perFloor = 500_000;
  odd.automaticDoors.perStop = null;
  odd.gearless = null;
  const said = liftWarnings(odd).map(warningAr);
  assert.ok(said.length >= 6);
  assert.ok(said.every((s) => s.length > 20 && !/undefined|null/.test(s)), said.join("\n"));
});

test("counts the days since the last review", () => {
  const now = Date.parse("2026-12-26T12:00:00Z");
  assert.equal(daysSince("2026-10-10T19:09:49Z", now), 76);
  assert.equal(daysSince(null, now), null);
  assert.deepEqual([0, 1, 2, 5, 76].map(daysAgoAr), ["اليوم", "أمس", "قبل يومين", "قبل 5 أيام", "قبل 76 يومًا"]);
});
