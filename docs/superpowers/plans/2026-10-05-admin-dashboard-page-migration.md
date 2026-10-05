# Admin Page Migration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Migrate 61 admin pages onto the foundation kit and enforce it with a ratcheting hygiene test.

**Architecture:** First, a node test (`lib/design/__tests__/page-hygiene.test.ts`) scans every dashboard page against banned patterns and a "uses PageHeader" rule. Pages on `lib/design/legacy-pages.ts` are exempt but must still be dirty. Then eight batch tasks migrate pages area by area, each removing its pages from the allowlist. A final task sweeps everything in a real browser.

**Tech Stack:** Next 16.3.6, React 19.2.8, Tailwind v4, `@/components/admin` kit, `@/lib/use-async`, `node:test` via tsx, Playwright (from `e2e/node_modules/playwright`).

**Spec:** `docs/superpowers/specs/2026-10-05-admin-dashboard-page-migration-design.md`. The rules each page must satisfy: `frontend-admin/ADMIN_DESIGN_SYSTEM.md`, `frontend-admin/GLOSSARY.md`.

## Global Constraints

- Work in worktree `.claude/worktrees/admin-foundation` on `feature/admin-foundation`. Stage explicit paths only; never `git add -A`.
- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Arabic only, in professional Egyptian Arabic. Use "الأصناف", never "المنتجات". Page titles match the nav labels in `lib/nav/nav-config.ts`.
- Colours: tokens only. No palette classes, no `bg-white`/`text-black`, no hex. Direction: logical classes only.
- No API or backend change. No behaviour removed: every column, field, filter, action, API call and validation stays.
- No `confirm()`/`prompt()`/`alert()`. Use `useConfirm` (`{ confirm, confirmDialog }`, render `{confirmDialog}`) or `usePrompt` (`{ prompt, dialog }`, render `{dialog}`). The confirm tone values are `"default" | "destructive"`.
- Lint gate: `npx eslint <touched files>` must be clean. The repo has pre-existing lint errors elsewhere. If a touched legacy file had errors before your change, you must not add new ones, and you should fix them where trivial.
- Gates per task: `npm test`, `npx tsc --noEmit`, the eslint gate, and Playwright load checks. Run `npm run build` only in the final task (a dev server shares `.next`).
- Running servers are shared. Do not start, stop or kill them: admin dev http://localhost:3003 (this worktree, hot reload) and API http://localhost:4422/api/v1. Login: admin@elevatorparts.com / admin123. This is not a superadmin, so `/dashboard/admins` and `/dashboard/danger-zone` can't be opened. Verify those two statically only.
- Never mutate real data in the browser. Open destructive confirms and cancel them.
- Disk is tight (about 1.5 GB). Screenshots are small JPEGs in the session scratchpad, deleted after inspection.

## Review Focus

1. **Behaviour silently dropped during a rewrite** (a column, a filter, an action button, a toast, a validation). The reviewer compares old vs new for every page.
2. **Dark mode:** text inherits light-on-light from legacy wrappers or feature components the page renders. Checked in the browser on the representative page.
3. **Lists at 375:** `ResponsiveTable` mobile mapping hides the key identifier or the primary action.
4. **Form pages:** submit and validation behaviour must be unchanged after swapping raw inputs for kit inputs (controlled values, `name` attributes, react-hook-form `register` wiring).
5. **Hygiene ratchet:** a page dropped from the allowlist without being migrated (the PageHeader rule catches it), or a migrated page whose feature component still carries palette classes (it renders dark-unsafe even though the page file is clean).

---

### Task 1: Page hygiene test (ratchet)

**Files:**
- Create: `frontend-admin/lib/design/legacy-pages.ts`
- Create: `frontend-admin/lib/design/__tests__/page-hygiene.test.ts`
- Modify (only if the test flags them): `frontend-admin/app/dashboard/page.tsx`, `app/dashboard/orders/page.tsx`, `app/dashboard/items/page.tsx`

**Interfaces:**
- Produces: `LEGACY_PAGES: readonly string[]` (paths relative to `app/dashboard`, e.g. `"returns/[id]/page.tsx"`), `REDIRECT_STUBS: readonly string[]`. Batch tasks delete entries from `LEGACY_PAGES`.

- [ ] **Step 1: Write `lib/design/legacy-pages.ts`**

```ts
/**
 * Pages not yet migrated to the admin kit (ADMIN_DESIGN_SYSTEM.md).
 * The hygiene test exempts them, but every entry must still be "dirty" —
 * remove a page from this list in the same commit that migrates it.
 * The heavy workflows at the bottom belong to sub-project 3.
 */
export const LEGACY_PAGES: readonly string[] = [
  // Operations
  "order-deposits/page.tsx",
  "returns/page.tsx",
  "returns/[id]/page.tsx",
  "returns/analytics/page.tsx",
  "service-requests/page.tsx",
  "service-requests/[id]/page.tsx",
  "maintenance/page.tsx",
  "maintenance/[id]/page.tsx",
  "support/page.tsx",
  "support/[id]/page.tsx",
  // Cabins
  "cabin-orders/page.tsx",
  "cabin-orders/deposits/page.tsx",
  "cabin-manufacturers/page.tsx",
  "cabin-manufacturers/new/page.tsx",
  "cabin-manufacturers/[id]/page.tsx",
  // Projects & BOM lists
  "projects/page.tsx",
  "projects/signals/page.tsx",
  "bom-patterns/page.tsx",
  "bom-patterns/coverage/page.tsx",
  // Catalog
  "item-requests/page.tsx",
  "listings/pending-review/page.tsx",
  "stock/page.tsx",
  "categories/page.tsx",
  "categories/new/page.tsx",
  "categories/[id]/edit/page.tsx",
  "brands/page.tsx",
  "brands/new/page.tsx",
  "brands/[id]/edit/page.tsx",
  "items/new/page.tsx",
  "items/[id]/edit/page.tsx",
  // Finance
  "commissions/page.tsx",
  "commissions/ledger/page.tsx",
  "commissions/supplier-payouts/page.tsx",
  "invoices/page.tsx",
  "financial/traders/page.tsx",
  "financial/traders/[id]/page.tsx",
  "wallet/page.tsx",
  "wallet/[userId]/page.tsx",
  // Accounts
  "traders/page.tsx",
  "traders/new/page.tsx",
  "users/page.tsx",
  "users/[id]/page.tsx",
  "admins/page.tsx",
  // Content
  "banners/page.tsx",
  "banners/new/page.tsx",
  "banners/[id]/edit/page.tsx",
  "blogs/page.tsx",
  "blogs/new/page.tsx",
  "blogs/[id]/edit/page.tsx",
  "blog-categories/page.tsx",
  "reviews/page.tsx",
  "completed-projects/page.tsx",
  "sections/page.tsx",
  "sections/new/page.tsx",
  "sections/[id]/edit/page.tsx",
  // System
  "whatsapp/page.tsx",
  "notifications/page.tsx",
  "service-coverage/page.tsx",
  "settings/page.tsx",
  "danger-zone/page.tsx",
  "activity/page.tsx",
  // Sub-project 3 — heavy workflows
  "analytics/page.tsx",
  "orders/[id]/page.tsx",
  "cabin-orders/[id]/page.tsx",
  "cabin-catalog/page.tsx",
  "bom-patterns/new/page.tsx",
  "bom-patterns/[id]/page.tsx",
  "bom-patterns/[id]/edit/page.tsx",
  "projects/[id]/page.tsx",
  "projects/[id]/offers/page.tsx",
  "traders/[id]/page.tsx",
];

/** Redirect-only routes — never scanned. */
export const REDIRECT_STUBS: readonly string[] = [
  "settings/company/page.tsx",
  "settings/system/page.tsx",
  "shipping-rates/page.tsx",
];
```

- [ ] **Step 2: Write the failing test** `lib/design/__tests__/page-hygiene.test.ts`

```ts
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
```

- [ ] **Step 3: Run it.** `cd frontend-admin && npm test`. Expected: the first three tests pass only if the pilots are clean and every legacy page is dirty. The rules self-test must pass. If the rules self-test fails, fix the regex (not the assertion), keeping each example's intent. If a pilot fails, fix the pilot (one-class token or logical swaps), not the rule. If a legacy page is reported clean (for example a page that already avoids every banned pattern), that's expected only if it also lacks `PageHeader`. The PageHeader rule guarantees all 71 legacy pages are dirty, so a "clean" report means a bug in the test. Investigate it.

- [ ] **Step 4: Run** `npx tsc --noEmit` and `npx eslint lib/design`. Both must be clean.

- [ ] **Step 5: Document the ratchet** with three lines in `ADMIN_DESIGN_SYSTEM.md` §9 (verification checklist): "`npm test` runs the page hygiene test; when you migrate a page, delete it from `lib/design/legacy-pages.ts` in the same commit."

- [ ] **Step 6: Commit**

```bash
git add frontend-admin/lib/design frontend-admin/ADMIN_DESIGN_SYSTEM.md
git commit -m "test(admin): page hygiene ratchet over every dashboard page

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Batch task recipe (Tasks 2–9)

Every batch task follows the same steps. The batch-specific part is the page list and notes in each task.

- [ ] **Step 1: Read** `ADMIN_DESIGN_SYSTEM.md`, `GLOSSARY.md` and the kit (`components/admin/index.ts` + the files you use). Look at the pilot `app/dashboard/orders/page.tsx`, which is the reference for a migrated list page.
- [ ] **Step 2: Before editing each page, list its behaviour inventory** in your report: columns or fields, filters, actions, API calls, toasts, validation, dialogs. This is the checklist the reviewer compares against.
- [ ] **Step 3: Migrate the page** per the spec's migration contract (header, colours, lists, states, dialogs, controls, direction and formatting, behaviour preserved, feature components the page renders). Keep the diff focused: don't refactor logic that isn't presentation.
- [ ] **Step 4: Delete the page from `LEGACY_PAGES`.** Run `npm test` and confirm hygiene is green for it.
- [ ] **Step 5: Browser check** with Playwright against :3003 (log in through `/login`):
  - Each page in the batch loads with no console errors and `document.documentElement.scrollWidth <= innerWidth` at 375.
  - For `[id]` routes, take a real id from the list page. If the local DB has none, say so.
  - Capture the batch's **representative page** at 1440 light, 1440 dark and 375 dark (JPEG quality 60) to `/private/tmp/claude-501/-Users-mahmoodmakhloof-Projects-elevator-ecommerce/fc628103-1a86-49aa-a0ff-d919a34a77b6/scratchpad/sp2/`. Read them, fix what's wrong, then delete them.
  - Dark mode: `localStorage['montra-admin-theme']='dark'` via `addInitScript`.
- [ ] **Step 6: Gates.** Run `npm test`, `npx tsc --noEmit`, and `npx eslint <touched files>`.
- [ ] **Step 7: Commit** per area or per 2–4 pages, with explicit paths and the trailer, e.g. `feat(admin): migrate returns pages to the admin kit`.

---

### Task 2: Operations batch

**Pages:**
- order-deposits
- returns, returns/[id], returns/analytics
- service-requests, service-requests/[id]
- maintenance, maintenance/[id]
- support, support/[id]

**Representative page:** returns.

**Notes:**
- order-deposits has 1 `confirm()` and settles deposits with CONFIRM/WAIVE/REJECT (`apiClient.settleOrderDeposit(id, action, reason?)`). Use `useConfirm` with `withReason`/`reasonRequired` where a reason is collected today.
- returns/[id] has 1 `confirm()` and 11 palette classes.
- returns has a private `statusColors` map; replace it with `StatusBadge`.
- returns/analytics: charts must use `CHART_COLORS`/`CHART_GRID`/`CHART_AXIS` from `@/lib/chart-colors`.
- service-requests/[id] has a raw `<table>`. Its feature components live in `components/service-requests/` (6); fix their colours.
- support has a raw `<select>` and a gradient h1. support/[id] has a gradient h1.
- maintenance/[id] is a detail page. Use `InfoList`/`Section`.

### Task 3: Cabins batch

**Pages:**
- cabin-orders, cabin-orders/deposits
- cabin-manufacturers, cabin-manufacturers/new, cabin-manufacturers/[id]

**Representative page:** cabin-orders.

**Notes:**
- cabin-orders has 39 palette classes and a private STATUS map of `bg-*-100 text-*-800` badges. Use `StatusBadge`; cabin statuses are covered by `STATUS_TONES`.
- cabin-orders/deposits has 7 palette classes and `bg-rose-50` banners. Use `ErrorState`, or a destructive-soft panel built from tokens.
- cabin-manufacturers has 12 palette badges.
- cabin-manufacturers/[id] has 1 `confirm()` and 9 palette classes.
- cabin-manufacturers/new is a form. Keep react-hook-form wiring intact.

### Task 4: Projects & BOM lists batch

**Pages:**
- projects, projects/signals
- bom-patterns, bom-patterns/coverage

**Representative page:** projects.

**Notes:**
- projects has 114 palette classes, with legacy gradient KPI cards (green/blue). Use `StatCard` with tones.
- projects/signals has a raw `<select>`, 2 raw `<table>`s and 21 palette classes.
- bom-patterns/coverage was built recently. Keep its availability semantics and tones exactly.
- Don't touch bom-patterns/new, [id] or [id]/edit (sub-project 3).

### Task 5: Catalog batch

**Pages:**
- item-requests, listings/pending-review, stock
- categories, categories/new, categories/[id]/edit
- brands, brands/new, brands/[id]/edit
- items/new, items/[id]/edit

**Representative page:** stock.

**Notes:**
- item-requests has 3 raw `<select>`s and a private `PENDING: "bg-orange-500"` map.
- stock has 31 palette classes and a gradient h1.
- categories (gradient h1, 1 `confirm()`) renders `components/.../CategoryTree`; fix its colours.
- brands has a raw `<table>`, 1 `confirm()` and a gradient h1. The new/edit pages use `BrandForm`; fix its English placeholder "Italy" to an Arabic example, e.g. "إيطاليا".
- items/new and items/[id]/edit render `components/items/SpecsEditor`. Keep the payload logic in `lib/items/*` untouched (it is unit-tested).

### Task 6: Finance batch

**Pages:**
- commissions, commissions/ledger, commissions/supplier-payouts, invoices
- financial/traders, financial/traders/[id]
- wallet, wallet/[userId]

**Representative page:** financial/traders.

**Notes:**
- commissions/ledger is 797 LOC with 21 palette classes. Migrate its presentation only; don't change ledger math. If the file needs splitting to stay readable, extract presentational subcomponents into `components/commissions/`.
- financial/traders has a raw `<table>` and 17 palette classes (green/red/blue-50 money pills). Use `Money` with `colored`/`signed`, or tone classes.
- financial/traders/[id] has 3 raw `<table>`s and 21 palette classes.
- invoices has 1 `confirm()` and the English placeholder "https://example.com/receipt.jpg". Change it to a neutral Arabic hint, e.g. "رابط صورة الإيصال".
- wallet: if the audit's `prompt()` exists here, replace it with `usePrompt` using `inputMode="decimal"` and validation.
- Money is always whole pounds via `Money`/`formatMoney`.

### Task 7: Accounts batch

**Pages:**
- traders, traders/new
- users, users/[id]
- admins

**Representative page:** traders.

**Notes:**
- traders has 2 raw `<select>`s, 15 palette classes (reliabilityBadgeClass, the commissionBalance pill) and a gradient h1.
- traders/new: the English placeholder "CR123456" must become an Arabic hint ("رقم السجل التجاري") and keep the `dir="ltr"` input.
- users has a raw `<select>` and a gradient h1. users/[id] has a gradient h1.
- admins is superadmin-only. It can't be opened with the local login, so migrate it statically with extra care: keep the AlertDialog flows and verify them by reading.
- Don't touch traders/[id] (sub-project 3).

### Task 8: Content batch

**Pages:**
- banners, banners/new, banners/[id]/edit
- blogs, blogs/new, blogs/[id]/edit, blog-categories
- reviews, completed-projects
- sections, sections/new, sections/[id]/edit

**Representative page:** banners.

**Notes:**
- banners, blog-categories, blogs, completed-projects and sections each have 1 `confirm()`.
- blogs/new and blogs/[id]/edit use `BlogForm`, which has a raw `<select>`. They also use `components/editor/RichTextEditor`, which calls `prompt()` for links/images: replace it with `usePrompt` inside the editor component.
- blogs/new and brands/new previously had no loading indicator for their submit. Add a pending state to the submit button.

### Task 9: System batch

**Pages:**
- whatsapp, notifications, service-coverage
- settings, danger-zone, activity

**Representative page:** settings.

**Notes:**
- settings renders `components/settings/tabs/*`. `ShippingTab` has a raw `<select>`. Keep `?tab=` deep links working; they are linked from the Cmd+K palette.
- danger-zone is superadmin-only. Migrate it statically; every destructive action stays behind its existing confirmation (use `useConfirm` with `withReason` if it types a confirmation phrase today, but keep the phrase check).
- activity and notifications have gradient h1s.
- whatsapp renders `Inbox`, `ControlsCard` and `ConnectionCard`; fix their colours.

---

### Task 10: Final sweep

**Files:** fixes only, in whichever files need them.

- [ ] **Step 1:** Confirm `LEGACY_PAGES` contains exactly the 10 sub-project-3 pages. `npm test` is green.
- [ ] **Step 2:** Playwright pass over every non-legacy dashboard route (including one `[id]` page per detail route that has data), at 375 and 1440, in light and dark. Check for no console errors and no page-level horizontal scroll. Record any dark-mode readability problem. Capture JPEGs only for problems, then delete them.
- [ ] **Step 3:** Grep `frontend-admin/components` (feature components, excluding `ui/` and `admin/`) for raw palette classes and physical direction. Fix the ones rendered by migrated pages; list the rest in the hand-off doc.
- [ ] **Step 4:** Run `npm test`, `npx tsc --noEmit`, eslint on every file touched in sub-project 2, and `npm run build` once. Afterwards, confirm the dev server still returns 200 on `/login`.
- [ ] **Step 5:** Update `docs/superpowers/plans/2026-10-05-admin-foundation-handoff.md`: mark the sub-project 2 hand-off items done or not done, and add anything new for sub-project 3.
- [ ] **Step 6:** Commit.
