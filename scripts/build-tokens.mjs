#!/usr/bin/env node
/**
 * Builds the shared design-token outputs from packages/tokens/tokens.json.
 *
 *   node scripts/build-tokens.mjs           write packages/tokens/tokens.css + tokens.ts
 *   node scripts/build-tokens.mjs --check   exit 1 if either output is stale (CI)
 *
 * tokens.json is the single source for the BASE tokens shared by frontend-client,
 * frontend-trader and frontend-admin (the values identical in all three apps):
 * { light, dark, theme }: `light`/`dark` map "--name" to a value; `theme` maps Tailwind
 * `--color-*` names to var() references (emitted in an `@theme inline` block). Values are HSL channels (no
 * hsl() wrapper) or complete CSS values, exactly as they were in each globals.css.
 *
 * After building, run `node scripts/sync-shared.mjs` to copy tokens.css into the
 * three apps (app/tokens.generated.css) and `--check` verifies the copies.
 * Per-app differences (shadows, header heights, admin extras) stay in each
 * app's globals.css, loaded AFTER the import so they win. See docs/SHARED_PACKAGES.md.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIR = path.join(ROOT, "packages/tokens");
const tokens = JSON.parse(fs.readFileSync(path.join(DIR, "tokens.json"), "utf8"));
const check = process.argv.includes("--check");

const block = (sel, map) =>
  `${sel} {\n${Object.entries(map).map(([k, v]) => `  ${k}: ${v};`).join("\n")}\n}\n`;

const css =
  `/* Montra base design tokens (v2 «الهوية الموحّدة»). Built from packages/tokens/tokens.json by scripts/build-tokens.mjs.\n` +
  `   Values are HSL channels so Tailwind opacity modifiers work. Rules and meaning: docs/MONTRA_DESIGN_SYSTEM.md. */\n\n` +
  block(":root", tokens.light) + "\n" + block(".dark", tokens.dark) +
  // Tailwind utilities for tokens that are not HSL channels (fill-logo-wing...).
  "\n" + block("@theme inline", tokens.theme);

const obj = (m) => `{\n${Object.entries(m).map(([k, v]) => `    ${JSON.stringify(k)}: ${JSON.stringify(v)},`).join("\n")}\n  }`;
const ts =
  `// Built from packages/tokens/tokens.json by scripts/build-tokens.mjs. Do not edit.\n` +
  `// The same base tokens the web apps load as CSS custom properties (see tokens.css).\n\n` +
  `export const tokens = {\n  light: ${obj(tokens.light)},\n  dark: ${obj(tokens.dark)},\n} as const;\n\n` +
  `export const themeAliases = ${obj(tokens.theme)} as const;\n\n` +
  `export type TokenName = keyof (typeof tokens)["light"] | keyof (typeof tokens)["dark"];\n`;

let drift = 0;
for (const [file, content] of [["tokens.css", css], ["tokens.ts", ts]]) {
  const p = path.join(DIR, file);
  const cur = fs.existsSync(p) ? fs.readFileSync(p, "utf8") : null;
  if (cur === content) continue;
  if (check) { console.error(`DRIFT packages/tokens/${file} (run node scripts/build-tokens.mjs)`); drift++; }
  else { fs.writeFileSync(p, content); console.log(`wrote packages/tokens/${file}`); }
}
if (check) process.exit(drift ? 1 : 0);
