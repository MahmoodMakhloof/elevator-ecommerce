import { test } from "node:test";
import assert from "node:assert/strict";
import { itemsAddress, neighbours } from "../list-memory";

test("a product knows the ones before and after it in the list it was opened from", () => {
  const order = JSON.stringify(["a", "b", "c"]);
  assert.deepEqual(neighbours("b", order), { previous: "a", next: "c" });
  assert.deepEqual(neighbours("a", order), { previous: undefined, next: "b" });
  assert.deepEqual(neighbours("c", order), { previous: "b", next: undefined });
});

test("opened from anywhere else, or with a broken memory, it has none", () => {
  for (const stored of [null, "", "nope", "{}", JSON.stringify(["x"])]) assert.deepEqual(neighbours("b", stored), {});
  assert.equal(itemsAddress(), "/dashboard/items");
});
