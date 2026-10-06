import { test } from "node:test";
import assert from "node:assert/strict";
import {
  NEEDS_ACTION_SOURCES,
  buildNeedsAction,
  countOf,
  countOpenTickets,
  countSubmittedDeposits,
} from "../needs-action";

const ok = (value: number): PromiseSettledResult<number> => ({ status: "fulfilled", value });
const fail = (): PromiseSettledResult<number> => ({ status: "rejected", reason: new Error("boom") });

test("there are seven sources, each with a unique key and a /dashboard href", () => {
  assert.equal(NEEDS_ACTION_SOURCES.length, 7);
  assert.equal(new Set(NEEDS_ACTION_SOURCES.map((s) => s.key)).size, 7);
  for (const s of NEEDS_ACTION_SOURCES) assert.match(s.href, /^\/dashboard\//);
});

test("all fulfilled: one row per source, in source order, with its count", () => {
  const rows = buildNeedsAction(NEEDS_ACTION_SOURCES.map((_, i) => ok(i + 1)));
  assert.deepEqual(rows.map((r) => r.key), NEEDS_ACTION_SOURCES.map((s) => s.key));
  assert.deepEqual(rows.map((r) => r.count), [1, 2, 3, 4, 5, 6, 7]);
  assert.equal(rows[0].label, NEEDS_ACTION_SOURCES[0].label);
  assert.equal(rows[0].href, NEEDS_ACTION_SOURCES[0].href);
});

test("rejected entries are dropped and the remaining order is preserved", () => {
  const results = NEEDS_ACTION_SOURCES.map((_, i) => (i === 1 || i === 4 ? fail() : ok(10 + i)));
  const rows = buildNeedsAction(results);
  assert.deepEqual(
    rows.map((r) => r.key),
    NEEDS_ACTION_SOURCES.filter((_, i) => i !== 1 && i !== 4).map((s) => s.key),
  );
  assert.deepEqual(rows.map((r) => r.count), [10, 12, 13, 15, 16]);
});

test("a zero count is kept (not treated as missing)", () => {
  const rows = buildNeedsAction(NEEDS_ACTION_SOURCES.map(() => ok(0)));
  assert.equal(rows.length, 7);
  assert.ok(rows.every((r) => r.count === 0));
});

test("all rejected gives an empty list", () => {
  assert.deepEqual(buildNeedsAction(NEEDS_ACTION_SOURCES.map(() => fail())), []);
});

test("non-finite or negative counts are dropped rather than shown", () => {
  const results = NEEDS_ACTION_SOURCES.map((_, i) => ok(i === 0 ? Number.NaN : i === 1 ? -1 : 3));
  const rows = buildNeedsAction(results);
  assert.deepEqual(rows.map((r) => r.key), NEEDS_ACTION_SOURCES.slice(2).map((s) => s.key));
});

test("countOf reads arrays, { data }, { total } and { count }", () => {
  assert.equal(countOf([1, 2, 3]), 3);
  assert.equal(countOf({ data: [1, 2] }), 2);
  assert.equal(countOf({ total: 41, data: [1] }), 41);
  assert.equal(countOf({ count: 5 }), 5);
  assert.throws(() => countOf(null));
  assert.throws(() => countOf({ unexpected: true }));
});

test("countOpenTickets counts only OPEN tickets", () => {
  assert.equal(
    countOpenTickets([{ status: "OPEN" }, { status: "PENDING" }, { status: "OPEN" }, { status: "CLOSED" }]),
    2,
  );
  assert.equal(countOpenTickets({ data: [{ status: "OPEN" }] }), 1);
  assert.throws(() => countOpenTickets(undefined));
});

test("countSubmittedDeposits counts only orders whose receipt was submitted", () => {
  assert.equal(
    countSubmittedDeposits([
      { depositStatus: "PENDING" },
      { depositStatus: "RECEIPT_SUBMITTED" },
      { depositStatus: "RECEIPT_SUBMITTED" },
      { depositStatus: "PENDING" },
    ]),
    2,
  );
  assert.equal(countSubmittedDeposits({ data: [{ depositStatus: "RECEIPT_SUBMITTED" }] }), 1);
  assert.equal(countSubmittedDeposits([]), 0);
  assert.throws(() => countSubmittedDeposits(undefined));
});
