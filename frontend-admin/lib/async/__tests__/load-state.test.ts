import { test } from "node:test";
import assert from "node:assert/strict";
import { dataAfterLoad, isRefreshing } from "../load-state";

const prev = ["old row"];

test("a successful load always shows its result", () => {
  for (const trigger of ["mount", "deps", "manual"] as const) {
    assert.deepEqual(dataAfterLoad(prev, trigger, { ok: true, value: ["new"] }), ["new"]);
  }
});

test("a failed deps-triggered load drops the previous filter's rows", () => {
  assert.equal(dataAfterLoad(prev, "deps", { ok: false }), undefined);
});

test("a failed manual reload keeps the rows already on screen", () => {
  assert.equal(dataAfterLoad(prev, "manual", { ok: false }), prev);
});

test("a failed first load has nothing to keep", () => {
  assert.equal(dataAfterLoad(undefined, "mount", { ok: false }), undefined);
});

test("refreshing means loading with rows already on screen", () => {
  assert.equal(isRefreshing(true, prev), true);
  assert.equal(isRefreshing(true, undefined), false);
  assert.equal(isRefreshing(false, prev), false);
  // An empty list is still data: a refresh over "no rows" is still a refresh.
  assert.equal(isRefreshing(true, []), true);
});
