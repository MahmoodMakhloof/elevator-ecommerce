import { test } from "node:test";
import assert from "node:assert/strict";
import { NEEDS_ACTION_SOURCES, buildNeedsAction, isOverdue, splitNeedsAction, waitingLabel } from "../needs-action";

const inbox = (entries: Array<[string, number, (number | null)?]>) => ({
  generatedAt: "2026-12-03T12:00:00Z",
  items: entries.map(([key, count, age]) => ({ key, count, oldestAgeHours: age ?? null })),
});
const all = (count: number) => inbox(NEEDS_ACTION_SOURCES.map((s) => [s.key, count]));

test("every source has a unique key and a /dashboard href", () => {
  assert.equal(new Set(NEEDS_ACTION_SOURCES.map((s) => s.key)).size, NEEDS_ACTION_SOURCES.length);
  for (const s of NEEDS_ACTION_SOURCES) assert.match(s.href, /^\/dashboard\//);
});

test("covers all five receipt pages, verification, partner applications, the three report queues and used listings", () => {
  const hrefs = NEEDS_ACTION_SOURCES.map((s) => s.href);
  for (const h of [
    "/dashboard/order-deposits",
    "/dashboard/cabin-orders/deposits",
    "/dashboard/commissions/payments",
    "/dashboard/tenders/payments",
    "/dashboard/providers/subscriptions",
    "/dashboard/verifications",
    "/dashboard/partner-applications",
    "/dashboard/market-reports",
    "/dashboard/providers/reports",
    "/dashboard/used-market?tab=reports",
    "/dashboard/used-market?tab=pending",
  ]) {
    assert.ok(hrefs.includes(h), h);
  }
});

test("covers disputes and stuck fulfilment: cabin disputes, visit disputes, escalated cabins, unsourced and failed sub-orders", () => {
  const byKey = new Map(NEEDS_ACTION_SOURCES.map((s) => [s.key, s.href]));
  assert.equal(byKey.get("cabinDisputes"), "/dashboard/cabin-orders?attention=DISPUTED");
  assert.equal(byKey.get("instantJobDisputes"), "/dashboard/providers/instant?view=disputes");
  assert.equal(byKey.get("cabinEscalated"), "/dashboard/cabin-orders?attention=ESCALATED");
  assert.equal(byKey.get("contractVisitDisputes"), "/dashboard/providers/contracts?disputed=1");
  assert.equal(byKey.get("subOrdersNeedSourcing"), "/dashboard/fulfilment?kind=needsSourcing");
  assert.equal(byKey.get("subOrdersDeliveryFailed"), "/dashboard/fulfilment?kind=deliveryFailed");
});

test("all answered: one row per source in source order, with label, href and count", () => {
  const rows = buildNeedsAction(all(2));
  assert.deepEqual(rows.map((r) => r.key), NEEDS_ACTION_SOURCES.map((s) => s.key));
  assert.ok(rows.every((r) => r.count === 2));
  assert.equal(rows[0].label, NEEDS_ACTION_SOURCES[0].label);
  assert.equal(rows[0].href, NEEDS_ACTION_SOURCES[0].href);
});

test("order follows the panel, not the response order; unknown keys are ignored", () => {
  const rows = buildNeedsAction(inbox([["supportTickets", 1], ["nope", 9], ["orderDeposits", 3]]));
  assert.deepEqual(rows.map((r) => [r.key, r.count]), [["orderDeposits", 3], ["supportTickets", 1]]);
});

test("a source missing from the response is hidden; a zero count is kept", () => {
  const rows = buildNeedsAction(inbox([["returns", 0], ["usedReports", 4, 30]]));
  assert.deepEqual(rows.map((r) => r.key), ["returns", "usedReports"]);
  assert.equal(rows.find((r) => r.key === "returns")!.count, 0);
});

test("age is kept only for a non-empty queue", () => {
  const rows = buildNeedsAction(inbox([["returns", 0, 50], ["usedReports", 4, 30], ["marketReports", 2, null]]));
  assert.equal(rows.find((r) => r.key === "returns")!.oldestAgeHours, null);
  assert.equal(rows.find((r) => r.key === "usedReports")!.oldestAgeHours, 30);
  assert.equal(rows.find((r) => r.key === "marketReports")!.oldestAgeHours, null);
});

test("bad shapes give an empty list; non-finite or negative counts are dropped", () => {
  assert.deepEqual(buildNeedsAction(null), []);
  assert.deepEqual(buildNeedsAction({}), []);
  assert.deepEqual(buildNeedsAction({ items: "x" }), []);
  const rows = buildNeedsAction(inbox([["returns", Number.NaN], ["supportTickets", -1], ["usedReports", 1]]));
  assert.deepEqual(rows.map((r) => r.key), ["usedReports"]);
});

test("splitNeedsAction: overdue first, then the biggest; the clear ones keep the panel order", () => {
  const { waiting, clear, total } = splitNeedsAction(
    buildNeedsAction(inbox([["orderDeposits", 0], ["supportTickets", 9, 2], ["returns", 1, 60], ["usedReports", 3, 30], ["pilotWaitlist", 0]])),
  );
  assert.deepEqual(waiting.map((r) => r.key), ["usedReports", "returns", "supportTickets"]);
  assert.deepEqual(clear.map((r) => r.key), ["orderDeposits", "pilotWaitlist"]);
  assert.equal(total, 13);
});

test("labels fit a small tile", () => {
  for (const s of NEEDS_ACTION_SOURCES) assert.ok(s.label.length <= 26, `${s.label} (${s.label.length})`);
});

test("waitingLabel and isOverdue", () => {
  assert.equal(waitingLabel(null), null);
  assert.equal(waitingLabel(0), "الأقدم منذ أقل من ساعة");
  assert.equal(waitingLabel(1), "الأقدم منذ ساعة");
  assert.equal(waitingLabel(5), "الأقدم منذ 5 ساعات");
  assert.equal(waitingLabel(24), "الأقدم منذ يوم");
  assert.equal(waitingLabel(49), "الأقدم منذ يومين");
  assert.equal(waitingLabel(24 * 14), "الأقدم منذ 14 يومًا");
  assert.equal(isOverdue(23), false);
  assert.equal(isOverdue(24), true);
  assert.equal(isOverdue(null), false);
});
