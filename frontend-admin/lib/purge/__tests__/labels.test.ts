import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { COUNT_LABELS } from "../labels";

const read = (path: string) => readFileSync(new URL(`../../../../backend/src/superadmin/${path}`, import.meta.url), "utf8");

test("every line of the delete preview has an Arabic name", () => {
  const footprint = read("footprint/footprint.ts");
  const map = /export const COUNT_AS[\s\S]*?\n};/.exec(footprint)![0];
  const keys = new Set([
    ...[...map.matchAll(/^\s+\w+: '(\w+)',$/gm)].map((m) => m[1]),
    ...[...map.matchAll(/as\('(\w+)'/g)].map((m) => m[1]),
    ...[...footprint.matchAll(/plus\('(\w+)'/g)].map((m) => m[1]),
  ]);
  for (const target of ["user", "trader", "order"]) {
    const counts = /counts\(s: \w+\): PurgeCounts \{[\s\S]*?\n  \}/.exec(read(`targets/${target}-purge.target.ts`))![0];
    for (const m of counts.matchAll(/^\s+(\w+):/gm)) keys.add(m[1]);
  }
  assert.ok(keys.size > 40, `found only ${keys.size} keys`);
  assert.deepEqual([...keys].filter((k) => !/[\u0600-\u06ff]/.test(COUNT_LABELS[k] ?? "")), []);
});
