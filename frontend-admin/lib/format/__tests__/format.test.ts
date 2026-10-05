import { test } from "node:test";
import assert from "node:assert/strict";
import { formatMoney, formatNumber, formatDateText, formatRelativeTime, formatSignedPercent, formatPercent } from "../format";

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

test("signed percent keeps the sign, rounds to whole points and shows a dash when unknown", () => {
  assert.equal(formatSignedPercent(35.4), "+٣٥٪");
  assert.equal(formatSignedPercent(-12), "-١٢٪");
  assert.equal(formatSignedPercent(0), "٠٪");
  assert.equal(formatSignedPercent(null), "—");
  assert.equal(formatSignedPercent(undefined), "—");
});

test("percent keeps up to two decimals by default and drops trailing zeros", () => {
  assert.equal(formatPercent(12.5), "١٢٫٥٪");
  assert.equal(formatPercent(12.345), "١٢٫٣٥٪");
  assert.equal(formatPercent(0), "٠٪");
  assert.equal(formatPercent(null), "٠٪");
  assert.equal(formatPercent(33.333, 0), "٣٣٪");
});

test("money stays whole pounds by default and shows exact piasters only when asked", () => {
  assert.equal(formatMoney(0.37), formatMoney(0));
  assert.match(formatMoney(0.37, { decimals: 2 }), /٠٫٣٧/);
  assert.match(formatMoney(-12.5, { decimals: 2 }), /١٢٫٥٠/);
  assert.equal(formatMoney(1575.4, { decimals: 0 }), formatMoney(1575.4));
});
