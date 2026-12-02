import { test } from "node:test";
import assert from "node:assert/strict";
import {
  dirtyKeys,
  displayValue,
  groupByDomain,
  isProfitSwitchOn,
  matchesSearch,
  validateValue,
  type RegistryDefinition,
} from "../registry-view";

const def = (over: Partial<RegistryDefinition>): RegistryDefinition => ({
  key: "x.key",
  tab: null,
  domain: "store",
  type: "number",
  label: "حد الإعلانات",
  description: "وصف",
  labelEn: "Listings cap",
  descriptionEn: "Description",
  placeholder: null,
  ...over,
});

test("search matches Arabic without hamza/ta-marbuta differences, English and the key", () => {
  const d = def({ label: "مدة الإعلان (أيام)", labelEn: "Listing lifetime", key: "usedMarket.listingDays" });
  assert.equal(matchesSearch(d, "اعلان"), true);
  assert.equal(matchesSearch(d, "مده"), true);
  assert.equal(matchesSearch(d, "lifetime"), true);
  assert.equal(matchesSearch(d, "usedmarket"), true);
  assert.equal(matchesSearch(d, "اعلان lifetime"), true);
  assert.equal(matchesSearch(d, "عمولة"), false);
  assert.equal(matchesSearch(d, "   "), true);
});

test("profit switch state: off value, numbers and selects", () => {
  const phase = def({ type: "select", profitSwitch: true, profitOffValue: "OPEN" });
  assert.equal(isProfitSwitchOn(phase, "OPEN"), false);
  assert.equal(isProfitSwitchOn(phase, "QUOTA"), true);
  const fee = def({ type: "number", profitSwitch: true, profitOffValue: "0" });
  assert.equal(isProfitSwitchOn(fee, "0"), false);
  assert.equal(isProfitSwitchOn(fee, "0.0"), false);
  assert.equal(isProfitSwitchOn(fee, "150"), true);
  assert.equal(isProfitSwitchOn(def({ type: "boolean" }), "1"), false, "not a switch");
});

test("validation mirrors the backend", () => {
  const n = def({ min: 1, max: 10 });
  assert.equal(validateValue(n, ""), null);
  assert.equal(validateValue(n, "5"), null);
  assert.match(validateValue(n, "0") ?? "", /تقل/);
  assert.match(validateValue(n, "11") ?? "", /تزيد/);
  assert.match(validateValue(n, "abc") ?? "", /رقم/);
  const s = def({ type: "select", options: [{ value: "OPEN", labelAr: "مفتوحة", labelEn: "Open" }] });
  assert.equal(validateValue(s, "OPEN"), null);
  assert.ok(validateValue(s, "CLOSED"));
  assert.ok(validateValue(def({ type: "json" }), "{bad"));
  assert.equal(validateValue(def({ type: "json" }), "{\"EG\":1}"), null);
});

test("grouping keeps domain order and drops empty domains", () => {
  const domains = [
    { id: "platform", labelAr: "المنصة", labelEn: "Platform", descriptionAr: "", descriptionEn: "" },
    { id: "catalog", labelAr: "الكتالوج", labelEn: "Catalog", descriptionAr: "", descriptionEn: "" },
    { id: "store", labelAr: "المتجر", labelEn: "Store", descriptionAr: "", descriptionEn: "" },
  ];
  const groups = groupByDomain(domains, [def({ key: "a", domain: "store" }), def({ key: "b", domain: "platform" })]);
  assert.deepEqual(groups.map((g) => g.domain.id), ["platform", "store"]);
});

test("dirty keys and display values", () => {
  assert.deepEqual(dirtyKeys({ a: "1", b: "2" }, { a: "1", b: "3" }), ["b"]);
  assert.equal(displayValue(def({ type: "boolean" }), "1"), "مفعّل");
  assert.equal(displayValue(def({ type: "select", options: [{ value: "OPEN", labelAr: "مفتوحة", labelEn: "Open" }] }), "OPEN"), "مفتوحة");
  assert.equal(displayValue(def({}), ""), "—");
  assert.equal(displayValue(def({ type: "json" }), "x".repeat(100), 10), "xxxxxxxxxx…");
});
