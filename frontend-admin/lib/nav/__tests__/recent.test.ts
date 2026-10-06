import { test } from "node:test";
import assert from "node:assert/strict";
import { pushRecent } from "../recent";

test("most recent first, deduplicated, capped at 6", () => {
  let l: string[] = [];
  for (const k of ["a", "b", "c", "a", "d", "e", "f", "g"]) l = pushRecent(l, k);
  assert.deepEqual(l, ["g", "f", "e", "d", "a", "c"]);
});

test("does not mutate input", () => {
  const l = ["a"];
  pushRecent(l, "b");
  assert.deepEqual(l, ["a"]);
});
