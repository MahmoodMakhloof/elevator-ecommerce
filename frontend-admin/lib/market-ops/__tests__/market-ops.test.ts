import { test } from "node:test";
import assert from "node:assert/strict";
import { durationText, isMutedNow, isoDay, percentText, REPORT_REASON, REPORT_TARGET, toggleIn, WEEKDAYS } from "../../market";

test("percent and duration texts", () => {
  assert.equal(percentText(null), "—");
  assert.match(percentText(12.5), /٪$/);
  assert.equal(durationText(undefined), "—");
  assert.match(durationText(30), /دقيقة$/);
  assert.match(durationText(90), /ساعة$/);
  assert.match(durationText(3 * 1440), /يوم$/);
});

test("mute is active without an end date or before it", () => {
  const now = new Date("2026-12-01T00:00:00Z");
  assert.equal(isMutedNow(null, now), false);
  assert.equal(isMutedNow({ marketMutedAt: null }, now), false);
  assert.equal(isMutedNow({ marketMutedAt: "2026-11-01T00:00:00Z", marketMutedUntil: null }, now), true);
  assert.equal(isMutedNow({ marketMutedAt: "2026-11-01T00:00:00Z", marketMutedUntil: "2026-12-02T00:00:00Z" }, now), true);
  assert.equal(isMutedNow({ marketMutedAt: "2026-11-01T00:00:00Z", marketMutedUntil: "2026-11-30T00:00:00Z" }, now), false);
});

test("labels cover every reason and target; helpers", () => {
  for (const r of ["SPAM", "MISLEADING", "ABUSIVE", "FRAUD", "NO_RESPONSE", "PROHIBITED", "OTHER"]) assert.ok(REPORT_REASON[r], r);
  for (const t of ["OFFER", "TRADER", "REQUEST", "CUSTOMER"]) assert.ok(REPORT_TARGET[t], t);
  assert.equal(WEEKDAYS.length, 7);
  assert.deepEqual(toggleIn(["a", "b"], "a"), ["b"]);
  assert.deepEqual(toggleIn(["a"], "b"), ["a", "b"]);
  assert.equal(isoDay(1, new Date("2026-12-01T10:00:00Z")), "2026-11-30");
});
