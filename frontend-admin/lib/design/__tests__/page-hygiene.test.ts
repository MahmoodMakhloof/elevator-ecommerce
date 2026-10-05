import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { LEGACY_PAGES, REDIRECT_STUBS } from "../legacy-pages";

const ROOT = fileURLToPath(new URL("../../../app/dashboard", import.meta.url));

const PALETTE =
  "slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose";
const PREFIX = "bg|text|border|from|to|via|ring|fill|stroke|divide|outline|decoration|placeholder|shadow";

/** [rule name, pattern] — matched per line, comments included (keep them clean too). */
export const RULES: [string, RegExp][] = [
  ["browser dialog", /(?<![\w.])(?:window\.)?(?:confirm|prompt|alert)\(\s*["'`]/],
  ["raw palette class", new RegExp(`\\b(?:${PREFIX})-(?:${PALETTE})-\\d{2,3}\\b`)],
  ["white/black class", /\b(?:bg|text|border)-(?:white|black)\b/],
  ["hex colour", /(?<![\w&/])#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/],
  ["gradient-clip heading", /\bbg-clip-text\b/],
  ["physical direction", /(?<![\w-])(?:-?(?:ml|mr|pl|pr)-(?:\d|px|auto)|-?(?:left|right)-(?:\d|px|full|auto)|text-(?:left|right))\b/],
  ["raw <select>", /<select[\s>]/],
  ["raw <table>", /<table[\s>]/],
];

function pages(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...pages(full));
    else if (name === "page.tsx") out.push(relative(ROOT, full).split(sep).join("/"));
  }
  return out;
}

function violations(rel: string): string[] {
  const src = readFileSync(join(ROOT, rel), "utf8");
  const hits: string[] = [];
  src.split("\n").forEach((line, i) => {
    for (const [name, re] of RULES) if (re.test(line)) hits.push(`${rel}:${i + 1} ${name}: ${line.trim().slice(0, 120)}`);
  });
  if (!/from\s+["']@\/components\/admin["']/.test(src) || !/<PageHeader\b/.test(src)) {
    hits.push(`${rel} does not render <PageHeader> from @/components/admin`);
  }
  return hits;
}

const ALL = pages(ROOT).filter((p) => !REDIRECT_STUBS.includes(p));

test("migrated pages follow ADMIN_DESIGN_SYSTEM.md", () => {
  const bad = ALL.filter((p) => !LEGACY_PAGES.includes(p)).flatMap(violations);
  assert.deepEqual(bad, [], `\n${bad.join("\n")}`);
});

test("legacy allowlist has no stale or duplicate entries", () => {
  assert.equal(new Set(LEGACY_PAGES).size, LEGACY_PAGES.length, "duplicate entry");
  for (const p of [...LEGACY_PAGES, ...REDIRECT_STUBS]) assert.ok(existsSync(join(ROOT, p)), `${p} does not exist`);
});

test("legacy pages are still dirty (remove a page from the list once migrated)", () => {
  const clean = LEGACY_PAGES.filter((p) => violations(p).length === 0);
  assert.deepEqual(clean, [], `these pages are clean — delete them from LEGACY_PAGES: ${clean.join(", ")}`);
});

test("rules catch what they should and spare what they should", () => {
  const hit = (s: string) => RULES.filter(([, re]) => re.test(s)).map(([n]) => n);
  assert.deepEqual(hit(`if (!confirm("حذف؟")) return;`), ["browser dialog"]);
  assert.deepEqual(hit(`const ok = await confirm({ title: "x" });`), []);
  assert.deepEqual(hit(`className="bg-green-100 text-green-800"`), ["raw palette class"]);
  assert.deepEqual(hit(`className="bg-success-soft text-success"`), []);
  assert.deepEqual(hit(`className="bg-white"`), ["white/black class"]);
  assert.deepEqual(hit(`stroke="#2D55C8"`), ["hex colour"]);
  assert.deepEqual(hit(`<bdi>#{order.id}</bdi> href="/a#b"`), []);
  assert.deepEqual(hit(`className="ms-2 ps-4 start-0 text-start"`), []);
  assert.deepEqual(hit(`className="ml-2"`), ["physical direction"]);
  assert.deepEqual(hit(`className="-right-1 text-left"`), ["physical direction"]);
  assert.deepEqual(hit(`className="top-1/2 -translate-y-1/2"`), []);
  assert.deepEqual(hit(`<select value={x}>`), ["raw <select>"]);
  assert.deepEqual(hit(`<SelectTrigger>`), []);
});
