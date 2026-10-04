import { test } from "node:test";
import assert from "node:assert/strict";
import { formatMoney, formatNumber, formatDateText, formatRelativeTime } from "../format";

test("money is whole EGP in Arabic digits and accepts Decimal strings", () => {
  const s = formatMoney("1575.40");
  assert.match(s, /١٬?٥٧٥/);
  assert.doesNotMatch(s, /[.,٫]٤/);
  assert.equal(formatMoney(null), formatMoney(0));
});

test("numbers use Arabic digits", () => {
  assert.equal(formatNumber(12), "١٢");
});

test("dates never render Invalid Date", () => {
  assert.equal(formatDateText(""), "");
  assert.equal(formatDateText("not-a-date"), "");
  assert.notEqual(formatDateText("2026-10-05T10:00:00Z"), "");
  assert.ok(formatDateText("2026-10-05T10:00:00Z", { withTime: true }).length >
            formatDateText("2026-10-05T10:00:00Z").length);
});

test("relative time is relative under a week and absolute after", () => {
  const now = new Date("2026-10-05T12:00:00Z");
  assert.match(formatRelativeTime("2026-10-05T11:55:00Z", now), /دقائق|دقيقة/);
  assert.equal(formatRelativeTime("2026-09-01T12:00:00Z", now), formatDateText("2026-09-01T12:00:00Z"));
});
