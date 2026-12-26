#!/usr/bin/env node
/**
 * Copies each package under packages/ into the apps that consume it.
 *
 *   node scripts/sync-shared.mjs            write the copies
 *   node scripts/sync-shared.mjs --check    exit 1 if any copy differs (CI)
 *
 * Why copies: every Docker image is built from a per-app context, so an app
 * cannot read ../packages at build time. The committed copy lives inside the
 * app, which also keeps scripts/deploy/plan.sh correct (a shared change shows
 * up as a change under each affected app). See docs/SHARED_PACKAGES.md.
 *
 * Zero dependencies, node only. Each copied file gets a "GENERATED" header and
 * may use {{VAR}} placeholders filled from the target's `vars`.
 *
 * To add a consumer or a package, edit MANIFEST below.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/**
 * src: file or directory under packages/. targets: file or directory paths per consumer;
 * optional `vars` fill {{VAR}} placeholders and `banner` is a line added under the header.
 */
const MANIFEST = [
  {
    src: "packages/used-market/components",
    targets: [{ to: "frontend-client/components/used" }, { to: "frontend-trader/components/used" }],
  },
  {
    // adapter.ts stays per-app (it binds each app's HTTP client).
    src: "packages/used-market/lib",
    targets: [{ to: "frontend-client/lib/used" }, { to: "frontend-trader/lib/used" }],
  },
  {
    src: "packages/tenders/counts.ts",
    targets: [{ to: "frontend-client/lib/tenders/counts.ts" }, { to: "frontend-trader/lib/tenders/counts.ts" }],
  },
  {
    src: "packages/monitoring/monitoring.ts",
    targets: [
      { to: "frontend-client/lib/monitoring.ts", vars: { APP: "client" } },
      { to: "frontend-trader/lib/monitoring.ts", vars: { APP: "trader" } },
      { to: "frontend-admin/lib/monitoring.ts", vars: { APP: "admin" } },
    ],
  },
  {
    src: "packages/usage-events/usage-events.ts",
    targets: [
      { to: "frontend-client/lib/analytics/usage-events.generated.ts" },
      { to: "frontend-trader/lib/analytics/usage-events.generated.ts" },
      { to: "frontend-admin/lib/analytics/usage-events.generated.ts" },
      { to: "mobile/packages/core/src/usage-events.generated.ts" },
    ],
  },
  {
    // Maintenance guides («دليل الصيانة»): pure TS data + hub helpers. The web keeps
    // importing @/content/guides; both apps render them natively (core).
    src: "packages/guides",
    targets: [
      { to: "frontend-client/content/guides" },
      {
        to: "mobile/packages/core/src/guides/content",
        banner: "// i18n-ignore-file: guide content is Arabic reference data (packages/guides), not UI copy.",
      },
    ],
  },
  {
    // Reading a fault code off a seven-segment display (docs/FAULT_CODES.md).
    src: "packages/fault-reader/reader.ts",
    targets: [
      { to: "frontend-client/lib/fault-codes/reader.ts" },
      { to: "frontend-admin/lib/fault-codes-reader.ts" },
      {
        to: "mobile/packages/core/src/faults/reader.ts",
        banner: "// i18n-ignore-file: names of the bars and groups are reference data (packages/fault-reader), not UI copy.",
      },
    ],
  },
  {
    // «بطاقة الكارت»: reading, settings and terminals of each card, beside its codes.
    src: "packages/fault-reader/cards.ts",
    targets: [
      { to: "frontend-client/lib/fault-codes/cards.ts" },
      {
        to: "mobile/packages/core/src/faults/cards.ts",
        banner: "// i18n-ignore-file: facts from the makers' catalogues, Arabic reference data (packages/fault-reader), not UI copy.",
      },
    ],
  },
  {
    src: "packages/fault-reader/SegmentDisplay.tsx",
    targets: [
      { to: "frontend-client/components/fault-codes/SegmentDisplay.tsx", vars: { READER: "@/lib/fault-codes/reader" } },
      { to: "frontend-admin/components/fault-codes/SegmentDisplay.tsx", vars: { READER: "@/lib/fault-codes-reader" } },
    ],
  },
  {
    // What a lift costs from the admin's price list: one arithmetic for the server and every screen.
    src: "packages/elevator-price/price.ts",
    targets: [
      { to: "backend/src/calculator/price.ts" },
      { to: "frontend-client/lib/calculator/price.ts" },
      { to: "frontend-admin/lib/calculator/price.ts" },
      { to: "mobile/packages/core/src/calculator/price.ts" },
    ],
  },
  {
    // The lift a visitor's choices come to, on the site's and the app's calculator.
    src: "packages/elevator-price/wish.ts",
    targets: [{ to: "frontend-client/lib/calculator/wish.ts" }, { to: "mobile/packages/core/src/calculator/wish.ts" }],
  },
  {
    // Base design tokens (docs/MONTRA_DESIGN_SYSTEM.md). tokens.css is built from
    // packages/tokens/tokens.json by scripts/build-tokens.mjs (run that first).
    src: "packages/tokens/tokens.css",
    targets: [
      { to: "frontend-client/app/tokens.generated.css" },
      { to: "frontend-trader/app/tokens.generated.css" },
      { to: "frontend-admin/app/tokens.generated.css" },
    ],
  },
];

const check = process.argv.includes("--check");

function listFiles(abs) {
  const out = [];
  for (const e of fs.readdirSync(abs, { withFileTypes: true })) {
    const p = path.join(abs, e.name);
    if (e.isDirectory()) out.push(...listFiles(p).map((f) => path.join(e.name, f)));
    else out.push(e.name);
  }
  return out.sort();
}

function render(srcRel, rel, text, vars = {}, banner = "") {
  const body = text.replace(/\{\{([A-Z_]+)\}\}/g, (m, k) => {
    if (!(k in vars)) throw new Error(`${srcRel}: no value for {{${k}}}`);
    return vars[k];
  });
  const css = srcRel.endsWith(".css");
  const header = css
    ? `/* GENERATED by scripts/sync-shared.mjs from ${srcRel}. Do not edit here: edit packages/tokens/tokens.json, run \`node scripts/build-tokens.mjs\` then \`node scripts/sync-shared.mjs\`. */\n`
    : `// GENERATED by scripts/sync-shared.mjs from ${srcRel}${rel ? "/" + rel : ""}. Do not edit here: edit the source and run \`node scripts/sync-shared.mjs\`.\n`;
  return header + (banner ? banner + "\n" : "") + body;
}

let drift = 0;
let written = 0;

function apply(destAbs, content) {
  const current = fs.existsSync(destAbs) ? fs.readFileSync(destAbs, "utf8") : null;
  if (current === content) return;
  const rel = path.relative(ROOT, destAbs);
  if (check) {
    console.error(`DRIFT ${rel}`);
    drift++;
  } else {
    fs.mkdirSync(path.dirname(destAbs), { recursive: true });
    fs.writeFileSync(destAbs, content);
    console.log(`wrote ${rel}`);
    written++;
  }
}

for (const entry of MANIFEST) {
  const srcAbs = path.join(ROOT, entry.src);
  const isDir = fs.statSync(srcAbs).isDirectory();
  for (const t of entry.targets) {
    if (isDir) {
      for (const rel of listFiles(srcAbs)) {
        const text = fs.readFileSync(path.join(srcAbs, rel), "utf8");
        apply(path.join(ROOT, t.to, rel), render(entry.src, rel, text, t.vars, t.banner));
      }
    } else {
      apply(path.join(ROOT, t.to), render(entry.src, "", fs.readFileSync(srcAbs, "utf8"), t.vars, t.banner));
    }
  }
}

if (check) {
  if (drift) {
    console.error(`\n${drift} generated file(s) differ from packages/. Run: node scripts/sync-shared.mjs  (and commit)`);
    process.exit(1);
  }
  console.log("shared packages are in sync.");
} else {
  console.log(written ? `${written} file(s) written.` : "already in sync.");
}
