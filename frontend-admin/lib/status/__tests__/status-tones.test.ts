import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getStatusTone, STATUS_TONES } from "../status-tones";

test("every value of every *Status enum in the schema has a tone", () => {
  const schema = readFileSync(new URL("../../../../backend/prisma/schema.prisma", import.meta.url), "utf8");
  for (const block of schema.matchAll(/enum (\w*Status) \{([^}]+)\}/g)) {
    for (const line of block[2].split("\n")) {
      const value = line.match(/^\s*([A-Z][A-Z_0-9]*)\b/)?.[1];
      if (value) assert.ok(value in STATUS_TONES, `${block[1]}.${value} has no tone`);
    }
  }
});

test("tone rules", () => {
  assert.equal(getStatusTone("DELIVERED"), "success");
  assert.equal(getStatusTone("PAID"), "success");
  assert.equal(getStatusTone("RECEIPT_SUBMITTED"), "warning"); // admin must act
  assert.equal(getStatusTone("PENDING_REVIEW"), "warning");
  assert.equal(getStatusTone("SHIPPED"), "info");
  assert.equal(getStatusTone("REJECTED"), "danger");
  assert.equal(getStatusTone("OVERDUE"), "danger");
  assert.equal(getStatusTone("CANCELLED"), "neutral");
});

test("unknown, empty and lowercase statuses never crash", () => {
  assert.equal(getStatusTone("SOMETHING_NEW"), "neutral");
  assert.equal(getStatusTone(undefined), "neutral");
  assert.equal(getStatusTone(""), "neutral");
  assert.equal(getStatusTone("delivered"), "success");
});
