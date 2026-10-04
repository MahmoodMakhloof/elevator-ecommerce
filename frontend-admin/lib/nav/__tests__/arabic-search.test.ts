import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeArabic, matchScore, rankByQuery } from "../arabic-search";

test("normalises alef forms, taa marbuta, alef maqsura, diacritics, tatweel", () => {
  assert.equal(normalizeArabic("إضافة"), "اضافه");
  assert.equal(normalizeArabic("آمنة"), "امنه");
  assert.equal(normalizeArabic("مستشفى"), "مستشفي");
  assert.equal(normalizeArabic("الطَّلبات"), "الطلبات");
  assert.equal(normalizeArabic("مـرتجعات"), "مرتجعات");
  assert.equal(normalizeArabic("  Orders  "), "orders");
});

test("spelling variants match", () => {
  assert.ok(matchScore("اضافه", ["طلبات إضافة الأصناف"]) > 0);
  assert.ok(matchScore("مرتجع", ["المرتجعات"]) > 0);
  assert.equal(matchScore("xyz", ["المرتجعات"]), 0);
});

test("ranking prefers exact > prefix > word-prefix > substring", () => {
  const items = ["الطلبات", "عربون طلبات الأصناف", "طلبات الكبائن"];
  const ranked = rankByQuery(items, "طلبات", (s) => [s]);
  assert.equal(ranked[0], "طلبات الكبائن"); // prefix beats word-prefix
  assert.equal(ranked.length, 3);           // "الطلبات" matches as substring
});

test("empty query returns everything in original order", () => {
  assert.deepEqual(rankByQuery(["ب", "أ"], "  ", (s) => [s]), ["ب", "أ"]);
});
