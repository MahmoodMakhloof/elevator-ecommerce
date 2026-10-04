# Admin Dashboard Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give `frontend-admin` the Montra identity, a scalable shell (grouped nav, topbar, Cmd+K palette, dark mode), a shared primitive kit, and three pilot pages rebuilt on it.

**Architecture:** Tokens and the UI kit are copied from `frontend-trader` (no shared package). Pure logic (nav model, breadcrumbs, Arabic search, status tones, formatting) lives in `lib/<area>/` and is unit-tested with the existing `node:test` runner. React primitives live in `components/admin/`, and shell components in `components/shell/`. Pages consume both. No backend change.

**Tech Stack:** Next 16.3.6 App Router, React 19.2.8, Tailwind v4 (`@theme inline`), shadcn new-york on Radix, lucide-react, react-hot-toast, `cmdk`, `node:test` via `tsx`.

**Spec:** `docs/superpowers/specs/2026-10-05-admin-dashboard-foundation-design.md`

## Global Constraints

- Arabic only. Copy is professional Egyptian Arabic, not colloquial ("تعذّر تحميل البيانات", not "معرفناش نحمّل"). Use "الأصناف", never "المنتجات".
- Colours only through tokens: no hex, and no `slate-* / gray-* / blue-* / green-* / red-* / orange-* / purple-*` classes in any file this plan creates.
- Logical direction only: `ms/me/ps/pe/start/end/text-start/text-end/border-s/border-e`; never `ml/mr/pl/pr/left/right/text-left/text-right` in new code.
- Never `window.confirm/prompt/alert` in new code; use `useConfirm()` / `usePrompt()`.
- localStorage keys: `montra-admin-theme`, `montra-admin-nav`, `montra-admin-recent`. Every access is wrapped in try/catch.
- Electric (`variant="electric"`) is used for at most one primary CTA per page.
- Keep every existing `components/ui` export name, prop, variant and size that admin pages use today: Button variants `default | destructive | ghost | outline | secondary` + sizes `sm | lg | icon | icon-sm`; Badge variants `default | secondary | destructive | outline`.
- Don't change API calls, auth logic or `superAdminOnly` semantics.
- Work happens in the worktree `.claude/worktrees/admin-foundation` on branch `feature/admin-foundation`. Stage explicit paths only; never `git add -A` (other sessions edit the main checkout).
- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Unit tests run with `cd frontend-admin && npm test` (runs `tsx --test lib/*/__tests__/*.test.ts`).

## Review Focus

1. **Nested-route active state:** on `/dashboard/cabin-orders/deposits` only "عربون الكبائن" is active, not "طلبات الكبائن"; on `/dashboard/orders/abc` "الطلبات" is active. Pinned in Task 4 tests.
2. **Arabic spelling variants in the palette:** typing "اضافه" finds "طلبات إضافة الأصناف", and "مرتجع" finds "المرتجعات". Pinned in Task 3 tests.
3. **Ordinary admin vs superadmin:** an ordinary admin never sees "حسابات المسؤولين" or "منطقة الخطر" in the sidebar **or the palette**. Pinned in Task 4 tests.
4. **Broken or blocked localStorage** (private mode, corrupted JSON in `montra-admin-nav` / `montra-admin-recent`): the shell still renders with defaults. Pinned in Task 4 tests (`parseStoredJSON`).
5. **Unknown or future status values** coming from the API: `StatusBadge` shows the raw value with the neutral tone and never crashes. Every `*Status` enum in `schema.prisma` has a tone. Pinned in Task 3 tests.

---

## File map

| File | Responsibility |
|---|---|
| `frontend-admin/app/globals.css` | Montra tokens (copied from trader) |
| `frontend-admin/lib/theme/theme-constants.ts` | storage key + no-flash init script (system default) |
| `frontend-admin/lib/theme/theme.ts` | `useTheme()` hook |
| `frontend-admin/lib/theme/__tests__/theme.test.ts` | init-script tests |
| `frontend-admin/components/ui/*` | UI kit upgraded to trader styling; new `dropdown-menu`, `tooltip`, `command` |
| `frontend-admin/lib/format/format.ts` | `formatMoney`, `formatNumber`, `formatDateText`, `formatRelativeTime` |
| `frontend-admin/lib/status/status-tones.ts` | `Tone`, `STATUS_TONES`, `getStatusTone` |
| `frontend-admin/lib/nav/arabic-search.ts` | `normalizeArabic`, `matchScore`, `rankByQuery` |
| `frontend-admin/lib/nav/nav-config.ts` | nav model, groups, active state, breadcrumbs, superadmin filter |
| `frontend-admin/lib/nav/storage.ts` | `parseStoredJSON`, `readStored`, `writeStored` |
| `frontend-admin/lib/chart-colors.ts` | `CHART_COLORS` css-var strings |
| `frontend-admin/lib/use-async.ts` | `useAsync()` fetch hook |
| `frontend-admin/components/admin/*` | primitive kit (barrel `index.ts`) |
| `frontend-admin/components/shell/*` | Sidebar, MobileNav, Topbar, Breadcrumbs, UserMenu, ThemeToggle, NotificationBell, CommandPalette, AdminGate, SkipLink, `use-nav-badges.ts` |
| `frontend-admin/app/dashboard/layout.tsx` | thin composition of the shell |
| `frontend-admin/app/dashboard/{loading,error}.tsx` | route-level states |
| `frontend-admin/ADMIN_DESIGN_SYSTEM.md`, `frontend-admin/GLOSSARY.md` | written rules |
| `frontend-admin/app/dashboard/{page,orders/page,items/page}.tsx` | pilots |

---

### Task 0: Worktree and cleanup

**Files:**
- Delete: `frontend-admin/app/dashboard/bom-patterns/new/page.tsx.backup`, `frontend-admin/app/dashboard/bom-patterns/[id]/page.tsx.backup`

- [ ] **Step 1: Create the worktree**

```bash
cd /Users/mahmoodmakhloof/Projects/elevator-ecommerce
git worktree add .claude/worktrees/admin-foundation -b feature/admin-foundation master
cd .claude/worktrees/admin-foundation/frontend-admin && npm install
```

- [ ] **Step 2: Baseline checks (record the results; pre-existing failures aren't yours to fix)**

```bash
npx tsc --noEmit; npm test; npm run lint 2>&1 | tail -5
```

- [ ] **Step 3: Remove the leftovers and commit**

```bash
git rm "app/dashboard/bom-patterns/new/page.tsx.backup" "app/dashboard/bom-patterns/[id]/page.tsx.backup"
grep -q "DS_Store" ../.gitignore || echo ".DS_Store" >> ../.gitignore
git add ../.gitignore
git commit -m "chore(admin): drop stale page backups

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 1: Montra tokens and dark mode

**Files:**
- Modify: `frontend-admin/app/globals.css` (full replace)
- Create: `frontend-admin/lib/theme/theme-constants.ts`, `frontend-admin/lib/theme/theme.ts`, `frontend-admin/lib/theme/__tests__/theme.test.ts`
- Modify: `frontend-admin/app/layout.tsx`

**Interfaces:**
- Produces: `THEME_STORAGE_KEY = "montra-admin-theme"`, `THEME_INIT_SCRIPT: string`, `type Theme = "light" | "dark"`, `useTheme(): { theme: Theme; setTheme(t: Theme): void; toggleTheme(): void }` from `@/lib/theme/theme`.

- [ ] **Step 1: Write the failing test** `lib/theme/__tests__/theme.test.ts`

```ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { THEME_INIT_SCRIPT, THEME_STORAGE_KEY } from "../theme-constants";

function run(stored: string | null, prefersDark: boolean, throws = false) {
  const classes = new Set<string>();
  const ctx = {
    localStorage: { getItem: () => { if (throws) throw new Error("blocked"); return stored; } },
    matchMedia: () => ({ matches: prefersDark }),
    document: { documentElement: { classList: { add: (c: string) => classes.add(c) } } },
  };
  new Function("localStorage", "matchMedia", "document", THEME_INIT_SCRIPT)(
    ctx.localStorage, ctx.matchMedia, ctx.document,
  );
  return classes.has("dark");
}

test("storage key is admin-scoped", () => {
  assert.equal(THEME_STORAGE_KEY, "montra-admin-theme");
});

test("saved choice wins over the system", () => {
  assert.equal(run("dark", false), true);
  assert.equal(run("light", true), false);
});

test("no saved choice follows the system", () => {
  assert.equal(run(null, true), true);
  assert.equal(run(null, false), false);
});

test("blocked storage never throws and stays light", () => {
  assert.equal(run(null, false, true), false);
});
```

- [ ] **Step 2: Run it and confirm it fails**

Run: `npm test`. Expected: FAIL, cannot find module `../theme-constants`.

- [ ] **Step 3: Implement** `lib/theme/theme-constants.ts`

```ts
// Server-safe (no "use client"): app/layout.tsx inlines THEME_INIT_SCRIPT as a string.

/** localStorage key shared by the no-flash script and useTheme(). Kept apart from the trader portal's key. */
export const THEME_STORAGE_KEY = "montra-admin-theme";

export type Theme = "light" | "dark";

/** Runs before paint: saved choice, else the OS preference. Never throws. */
export const THEME_INIT_SCRIPT = `(function(){try{var s=localStorage.getItem('${THEME_STORAGE_KEY}');var d=s?s==='dark':matchMedia('(prefers-color-scheme: dark)').matches;if(d)document.documentElement.classList.add('dark');}catch(e){}})();`;
```

`lib/theme/theme.ts`: copy `frontend-trader/lib/theme.ts` verbatim, changing only the import path to `./theme-constants`. Replace the JSDoc "default light like the storefront" with "default follows the OS until the admin picks one".

- [ ] **Step 4: Run tests.** `npm test`. Expected: PASS.

- [ ] **Step 5: Replace `app/globals.css`**

```bash
cp ../frontend-trader/app/globals.css app/globals.css
```

Then edit the header comment of `app/globals.css` so its first lines read:

```css
/*
 * Montra admin tokens. Ported 1:1 from frontend-trader/app/globals.css, which
 * is itself ported from frontend-client ("Elevated Premium Industrial").
 * Keep the three copies in sync by hand. Never hardcode hex or palette classes.
 */
```

Check that the copied file references nothing that doesn't exist in admin: `grep -n "@import\|@plugin\|url(" app/globals.css`. Only `tailwindcss` and `tw-animate-css` imports are allowed, and both are installed.

- [ ] **Step 6: Wire the no-flash script** in `app/layout.tsx`

Add `import { THEME_INIT_SCRIPT } from "@/lib/theme/theme-constants";`, then change `<html>` to:

```tsx
<html lang="ar" dir={ADMIN_DIRECTION} suppressHydrationWarning>
  <head>
    <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
  </head>
```

Style the toaster with tokens and keep it at the top-left (RTL start side):

```tsx
<Toaster
  position="top-left"
  toastOptions={{
    className: "!bg-card !text-card-foreground !border !border-border !shadow-md !rounded-md",
    duration: 4000,
  }}
/>
```

- [ ] **Step 7: Verify.** `npx tsc --noEmit && npm run build`. Expected: both succeed.

- [ ] **Step 8: Commit**

```bash
git add app/globals.css app/layout.tsx lib/theme
git commit -m "feat(admin): Montra tokens + system-aware dark mode

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: UI kit upgrade

**Files:**
- Modify: `frontend-admin/components/ui/{button,badge,card,dialog,alert-dialog,input,textarea,label,select,tabs,table,skeleton}.tsx`
- Modify (tokens only): `frontend-admin/components/ui/{checkbox,switch,brand-select,category-select,main-sub-category-select,loading}.tsx`
- Create: `frontend-admin/components/ui/{dropdown-menu,tooltip,command}.tsx`
- Modify: `frontend-admin/package.json`

**Interfaces:**
- Produces: Button variants `default | electric | secondary | outline | ghost | link | destructive | success`, sizes `sm | default | lg | xl | icon | icon-sm | icon-lg`. Badge variants `neutral | primary | success | warning | danger | info | outline | default | secondary | destructive`. Standard shadcn exports for `DropdownMenu*`, `Tooltip*` (`TooltipProvider`, `Tooltip`, `TooltipTrigger`, `TooltipContent`), and `Command*` (`Command`, `CommandInput`, `CommandList`, `CommandEmpty`, `CommandGroup`, `CommandItem`, `CommandSeparator`, `CommandShortcut`).

- [ ] **Step 1: Capture the public surface before changing anything**

```bash
for f in button badge card dialog alert-dialog input textarea label select tabs table skeleton; do
  echo "== $f"; grep -oE "^export \{[^}]*\}|^export (function|const) [A-Za-z]+" components/ui/$f.tsx | tr '\n' ' '; echo
done > /tmp/admin-ui-exports-before.txt
cat /tmp/admin-ui-exports-before.txt
```

- [ ] **Step 2: Copy the trader files**

```bash
for f in button badge card dialog alert-dialog input textarea label select tabs table skeleton; do
  cp ../frontend-trader/components/ui/$f.tsx components/ui/$f.tsx
done
```

- [ ] **Step 3: Restore any export that disappeared.** Re-run the Step 1 loop into `/tmp/admin-ui-exports-after.txt` and `diff` the two files. For every name present before and missing after, add it back to the new file: either re-export an equivalent or port the old implementation restyled with tokens. Also fix trader-only imports: `grep -n "@/lib/i18n" components/ui/*.tsx`. Each hit must lose its `useI18n` dependency, with literal Arabic strings in its place (close label "إغلاق", "جاري التحميل…").

- [ ] **Step 4: Restyle admin-only components with tokens.** In `checkbox`, `switch`, `brand-select`, `category-select`, `main-sub-category-select` and `loading`, replace every raw palette class (`grep -nE "(slate|gray|zinc|neutral|blue|green|red|orange|purple|white|black)-?[0-9]*" components/ui/{checkbox,switch,brand-select,category-select,main-sub-category-select,loading}.tsx`) with tokens: `bg-white`→`bg-card`, `text-gray-500`→`text-muted-foreground`, `border-gray-*`→`border-border`, `bg-blue-600`→`bg-primary`, `text-red-*`→`text-destructive`. Logic stays untouched.

- [ ] **Step 5: Add dependencies and new primitives**

```bash
npm install @radix-ui/react-dropdown-menu @radix-ui/react-tooltip cmdk
```

Write `components/ui/dropdown-menu.tsx`, `tooltip.tsx` and `command.tsx` as the standard shadcn new-york sources for these three components, with these adjustments:
- Content surfaces use `bg-popover text-popover-foreground border-border shadow-md rounded-md`.
- Items use `focus:bg-accent focus:text-accent-foreground`.
- Use logical spacing (`ps-8` for inset items; `ms-auto` for shortcuts).
- `command.tsx` exports `CommandDialog({ open, onOpenChange, children, title = "بحث سريع" })`, built on our `Dialog` with a visually hidden `DialogTitle`, `DialogContent className="overflow-hidden p-0 sm:max-w-xl top-[15%] translate-y-0"`, and the `Command` root `className="[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:text-muted-foreground"`.

- [ ] **Step 6: Verify nothing broke**

```bash
npx tsc --noEmit && npm run lint && npm run build
```

Expected: no new errors compared with the Task 0 baseline. If a page fails on a removed prop or variant, fix it **in the ui component** (add the alias), not in the page.

- [ ] **Step 7: Commit**

```bash
git add components/ui package.json package-lock.json
git commit -m "feat(admin): trader UI kit, dropdown-menu, tooltip, command

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Pure helpers (formatting, status tones, Arabic search, storage, charts)

**Files:**
- Create: `frontend-admin/lib/format/format.ts`, `frontend-admin/lib/format/__tests__/format.test.ts`
- Create: `frontend-admin/lib/status/status-tones.ts`, `frontend-admin/lib/status/__tests__/status-tones.test.ts`
- Create: `frontend-admin/lib/nav/arabic-search.ts`, `frontend-admin/lib/nav/__tests__/arabic-search.test.ts`
- Create: `frontend-admin/lib/chart-colors.ts`

**Interfaces:**
- Produces:
  - `formatMoney(v: number | string | null | undefined): string`, whole EGP in `ar-EG`
  - `formatNumber(v: number | string | null | undefined): string`
  - `formatDateText(v: string | number | Date | null | undefined, opts?: { withTime?: boolean }): string`, which returns `""` for empty or invalid input
  - `formatRelativeTime(v, now?: Date): string`
  - `type Tone = "neutral" | "primary" | "success" | "warning" | "danger" | "info"`
  - `STATUS_TONES: Record<string, Tone>`
  - `getStatusTone(status: string | null | undefined): Tone`, which falls back to `neutral`
  - `TONE_SOFT_CLASSES`, `TONE_TEXT_CLASSES: Record<Tone, string>`
  - `normalizeArabic(s: string): string`
  - `matchScore(query: string, haystacks: string[]): number`, where 0 means no match
  - `rankByQuery<T>(items: T[], query: string, fields: (t: T) => string[]): T[]`
  - `CHART_COLORS: readonly string[]`, the css vars `hsl(var(--chart-1))`…`hsl(var(--chart-5))`

- [ ] **Step 1: Write the failing tests**

`lib/format/__tests__/format.test.ts`:

```ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { formatMoney, formatNumber, formatDateText, formatRelativeTime } from "../format";

test("money is whole EGP in Arabic digits and accepts Decimal strings", () => {
  const s = formatMoney("1575.40");
  assert.match(s, /١٬?٥٧٥/);
  assert.doesNotMatch(s, /[.,٫]٤/);
  assert.equal(formatMoney(null), formatMoney(0));
});

test("numbers use Arabic digits", () => {
  assert.equal(formatNumber(12), "١٢");
});

test("dates never render Invalid Date", () => {
  assert.equal(formatDateText(""), "");
  assert.equal(formatDateText("not-a-date"), "");
  assert.notEqual(formatDateText("2026-10-05T10:00:00Z"), "");
  assert.ok(formatDateText("2026-10-05T10:00:00Z", { withTime: true }).length >
            formatDateText("2026-10-05T10:00:00Z").length);
});

test("relative time is relative under a week and absolute after", () => {
  const now = new Date("2026-10-05T12:00:00Z");
  assert.match(formatRelativeTime("2026-10-05T11:55:00Z", now), /دقائق|دقيقة/);
  assert.equal(formatRelativeTime("2026-09-01T12:00:00Z", now), formatDateText("2026-09-01T12:00:00Z"));
});
```

`lib/status/__tests__/status-tones.test.ts`:

```ts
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
```

`lib/nav/__tests__/arabic-search.test.ts`:

```ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeArabic, matchScore, rankByQuery } from "../arabic-search";

test("normalises alef forms, taa marbuta, alef maqsura, diacritics, tatweel", () => {
  assert.equal(normalizeArabic("إضافة"), "اضافه");
  assert.equal(normalizeArabic("آمنة"), "امنه");
  assert.equal(normalizeArabic("مستشفى"), "مستشفي");
  assert.equal(normalizeArabic("الطَّلبات"), "الطلبات");
  assert.equal(normalizeArabic("مـرتجعات"), "مرتجعات");
  assert.equal(normalizeArabic("  Orders  "), "orders");
});

test("spelling variants match", () => {
  assert.ok(matchScore("اضافه", ["طلبات إضافة الأصناف"]) > 0);
  assert.ok(matchScore("مرتجع", ["المرتجعات"]) > 0);
  assert.equal(matchScore("xyz", ["المرتجعات"]), 0);
});

test("ranking prefers exact > prefix > word-prefix > substring", () => {
  const items = ["الطلبات", "عربون طلبات الأصناف", "طلبات الكبائن"];
  const ranked = rankByQuery(items, "طلبات", (s) => [s]);
  assert.equal(ranked[0], "طلبات الكبائن"); // prefix beats word-prefix
  assert.equal(ranked.length, 3);           // "الطلبات" matches as substring
});

test("empty query returns everything in original order", () => {
  assert.deepEqual(rankByQuery(["ب", "أ"], "  ", (s) => [s]), ["ب", "أ"]);
});
```

- [ ] **Step 2: Run them and confirm they fail.** `npm test`. Expected: FAIL, modules not found.

- [ ] **Step 3: Implement**

`lib/format/format.ts`:

```ts
import { ADMIN_LOCALE } from "../i18n";

function toNumber(v: number | string | null | undefined): number {
  const n = typeof v === "string" ? Number(v) : v ?? 0;
  return Number.isFinite(n) ? (n as number) : 0;
}

/** Whole Egyptian pounds ("١٬٥٧٥ ج.م."), never decimals (owner rule). */
export function formatMoney(v: number | string | null | undefined): string {
  return new Intl.NumberFormat(ADMIN_LOCALE, {
    style: "currency", currency: "EGP", minimumFractionDigits: 0, maximumFractionDigits: 0,
  }).format(toNumber(v));
}

export function formatNumber(v: number | string | null | undefined): string {
  return new Intl.NumberFormat(ADMIN_LOCALE, { maximumFractionDigits: 0 }).format(toNumber(v));
}

function toDate(v: string | number | Date | null | undefined): Date | null {
  if (v === null || v === undefined || v === "") return null;
  const d = v instanceof Date ? v : new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** "٥ أكتوبر ٢٠٢٦" (+ time). "" for empty/invalid so tables never show "Invalid Date". */
export function formatDateText(
  v: string | number | Date | null | undefined,
  { withTime = false }: { withTime?: boolean } = {},
): string {
  const d = toDate(v);
  if (!d) return "";
  return new Intl.DateTimeFormat(ADMIN_LOCALE, {
    dateStyle: "medium", ...(withTime ? { timeStyle: "short" as const } : {}),
  }).format(d);
}

/** "منذ ٥ دقائق" under a week, else formatDateText(). */
export function formatRelativeTime(v: string | number | Date | null | undefined, now: Date = new Date()): string {
  const d = toDate(v);
  if (!d) return "";
  const s = Math.round((d.getTime() - now.getTime()) / 1000);
  const a = Math.abs(s);
  const rtf = new Intl.RelativeTimeFormat(ADMIN_LOCALE, { numeric: "auto" });
  if (a < 60) return rtf.format(0, "second");
  if (a < 3600) return rtf.format(Math.round(s / 60), "minute");
  if (a < 86400) return rtf.format(Math.round(s / 3600), "hour");
  if (a < 7 * 86400) return rtf.format(Math.round(s / 86400), "day");
  return formatDateText(d);
}
```

`lib/status/status-tones.ts`:

```ts
/**
 * One status→tone map for the whole admin (replaces per-page colour maps).
 *   success → done / paid / approved / live
 *   warning → NEEDS ADMIN ACTION (pending, receipt submitted, under review)
 *   info    → in progress / informational
 *   danger  → failed / rejected / overdue / blocked
 *   neutral → cancelled / closed / archived / not applicable
 */
export type Tone = "neutral" | "primary" | "success" | "warning" | "danger" | "info";

export const STATUS_TONES: Record<string, Tone> = {
  // success
  ACCEPTED: "success", ACTIVE: "success", APPROVED: "success", CASH_RECEIVED: "success",
  COMPLETED: "success", CONFIRMED: "success", DELIVERED: "success", DONE: "success",
  MERGED: "success", PAID: "success", PUBLISHED: "success", RESOLVED: "success",
  SENT: "success", SETTLED: "success", ORDERED: "success", NORMAL: "success",
  // warning — admin must act
  PENDING: "warning", PENDING_CONFIRMATION: "warning", PENDING_PAYMENT: "warning",
  PENDING_QUOTES: "warning", PENDING_REVIEW: "warning", RECEIPT_SUBMITTED: "warning",
  REQUESTED: "warning", UNDER_REVIEW: "warning", SUBMITTED: "warning", OPEN: "warning",
  UNPAID: "warning", WARNING: "warning", RE_SCHEDULED: "warning", ACCRUED: "warning",
  // info — in progress
  PROCESSING: "info", SHIPPED: "info", ASSIGNED: "info", IN_PROGRESS: "info",
  SCHEDULED: "info", INSPECTED: "info", QUOTED: "info", ISSUED: "info", INVOICED: "info",
  QUEUED: "info", RECEIVED: "info", PAUSED: "info",
  // danger
  FAILED: "danger", DELIVERY_FAILED: "danger", REJECTED: "danger", OVERDUE: "danger",
  BLOCKED: "danger", FORFEITED: "danger", MISSED: "danger", DECLINED: "danger",
  TIMEOUT: "danger", EXPIRED: "danger",
  // neutral
  CANCELLED: "neutral", CLOSED: "neutral", VOID: "neutral", WAIVED: "neutral",
  REVERSED: "neutral", REFUNDED: "neutral", SUPERSEDED: "neutral", SKIPPED: "neutral",
  NOT_REQUIRED: "neutral", NOT_DUE: "neutral", DRAFT: "neutral", INACTIVE: "neutral",
};

export function getStatusTone(status: string | null | undefined): Tone {
  if (!status) return "neutral";
  return STATUS_TONES[status.toUpperCase()] ?? "neutral";
}

export const TONE_SOFT_CLASSES: Record<Tone, string> = {
  neutral: "bg-muted text-muted-foreground",
  primary: "bg-accent text-accent-foreground",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-destructive-soft text-destructive",
  info: "bg-info-soft text-info",
};

export const TONE_TEXT_CLASSES: Record<Tone, string> = {
  neutral: "text-foreground",
  primary: "text-primary",
  success: "text-success",
  warning: "text-warning",
  danger: "text-destructive",
  info: "text-info",
};
```

`lib/nav/arabic-search.ts`:

```ts
const DIACRITICS = /[ً-ْٰـ]/g; // harakat, superscript alef, tatweel

export function normalizeArabic(s: string): string {
  return s
    .replace(DIACRITICS, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** 100 exact, 80 prefix, 60 word-prefix, 40 substring, 30 all tokens present, 0 none. */
export function matchScore(query: string, haystacks: string[]): number {
  const q = normalizeArabic(query);
  if (!q) return 1;
  const tokens = q.split(" ");
  let best = 0;
  for (const h of haystacks) {
    const n = normalizeArabic(h);
    let s = 0;
    if (n === q) s = 100;
    else if (n.startsWith(q)) s = 80;
    else if (n.split(" ").some((w) => w.startsWith(q))) s = 60;
    else if (n.includes(q)) s = 40;
    else if (tokens.length > 1 && tokens.every((t) => n.includes(t))) s = 30;
    if (s > best) best = s;
  }
  return best;
}

/** Stable: equal scores keep input order. Empty query → items unchanged. */
export function rankByQuery<T>(items: T[], query: string, fields: (t: T) => string[]): T[] {
  if (!normalizeArabic(query)) return items;
  return items
    .map((item, i) => ({ item, i, s: matchScore(query, fields(item)) }))
    .filter((r) => r.s > 0)
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map((r) => r.item);
}
```

Check the ranking test by hand. For the query "طلبات": "طلبات الكبائن" scores 80 (prefix). "عربون طلبات الأصناف" scores 60 (word prefix). "الطلبات" scores 40 (substring, since no word starts with "طلبات"). The expected order is therefore the prefix match first.

`lib/chart-colors.ts`:

```ts
/** Chart series colours from tokens (light/dark aware). Never hex in charts. */
export const CHART_COLORS = [1, 2, 3, 4, 5].map((n) => `hsl(var(--chart-${n}))`) as readonly string[];
export const CHART_GRID = "hsl(var(--border))";
export const CHART_AXIS = "hsl(var(--muted-foreground))";
```

- [ ] **Step 4: Run tests.** `npm test`. Expected: PASS. If the schema test lists a missing value, add it to `STATUS_TONES` under the rule it fits, then re-run.

- [ ] **Step 5: Commit**

```bash
git add lib/format lib/status lib/nav/arabic-search.ts lib/nav/__tests__/arabic-search.test.ts lib/chart-colors.ts
git commit -m "feat(admin): formatting, status tones, Arabic search, chart colours

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Navigation model

**Files:**
- Create: `frontend-admin/lib/nav/nav-config.ts`, `frontend-admin/lib/nav/storage.ts`, `frontend-admin/lib/nav/__tests__/nav-config.test.ts`

**Interfaces:**
- Consumes: `normalizeArabic` (Task 3).
- Produces:
  ```ts
  type NavGroupKey = "home"|"operations"|"cabins"|"projects"|"catalog"|"finance"|"accounts"|"content"|"system";
  interface NavItem { key: string; label: string; href: string; icon: LucideIcon; group: NavGroupKey;
    keywords?: string[]; superAdminOnly?: boolean; placement: "sidebar" | "palette"; kind: "page" | "action";
    badge?: "serviceActions"; }
  interface NavGroup { key: NavGroupKey; label: string }
  NAV_GROUPS: NavGroup[]; NAV_ITEMS: NavItem[];
  getNavItems(isSuperAdmin: boolean): NavItem[];
  getSidebarGroups(isSuperAdmin: boolean): { group: NavGroup; items: NavItem[] }[];
  findActiveItem(pathname: string, search: string, items: NavItem[]): NavItem | undefined;
  isNavItemActive(item: NavItem, pathname: string, search: string, items: NavItem[]): boolean;
  resolveBreadcrumbs(pathname: string, search?: string): { label: string; href?: string }[];
  REDIRECT_STUBS: string[];
  // storage.ts
  parseStoredJSON<T>(raw: string | null, fallback: T, guard: (v: unknown) => v is T): T;
  readStored<T>(key: string, fallback: T, guard: (v: unknown) => v is T): T;
  writeStored(key: string, value: unknown): void;
  ```

- [ ] **Step 1: Write the failing test** `lib/nav/__tests__/nav-config.test.ts`

```ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  NAV_ITEMS, NAV_GROUPS, REDIRECT_STUBS, getNavItems, getSidebarGroups,
  isNavItemActive, findActiveItem, resolveBreadcrumbs,
} from "../nav-config";
import { parseStoredJSON } from "../storage";

const DASHBOARD = fileURLToPath(new URL("../../../app/dashboard", import.meta.url));

function staticRoutes(dir: string, base = "/dashboard"): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      if (name.startsWith("[")) continue;
      out.push(...staticRoutes(full, `${base}/${name}`));
    } else if (name === "page.tsx") out.push(base);
  }
  return out;
}

test("hrefs and keys are unique", () => {
  const hrefs = NAV_ITEMS.map((i) => i.href);
  assert.equal(new Set(hrefs).size, hrefs.length, "duplicate href");
  const keys = NAV_ITEMS.map((i) => i.key);
  assert.equal(new Set(keys).size, keys.length, "duplicate key");
});

test("every static page is reachable from the nav or palette", () => {
  const reachable = new Set(NAV_ITEMS.map((i) => i.href.split("?")[0]));
  for (const route of staticRoutes(DASHBOARD)) {
    if (REDIRECT_STUBS.includes(route)) continue;
    assert.ok(reachable.has(route), `${route} is missing from nav-config`);
  }
});

test("every group has at least one sidebar item and every item has a known group", () => {
  const groupKeys = new Set(NAV_GROUPS.map((g) => g.key));
  for (const i of NAV_ITEMS) assert.ok(groupKeys.has(i.group), i.key);
  for (const { items } of getSidebarGroups(true)) assert.ok(items.length > 0);
});

test("superadmin-only destinations are hidden from ordinary admins everywhere", () => {
  const ordinary = getNavItems(false).map((i) => i.href);
  assert.ok(!ordinary.includes("/dashboard/admins"));
  assert.ok(!ordinary.includes("/dashboard/danger-zone"));
  const flat = getSidebarGroups(false).flatMap((g) => g.items.map((i) => i.href));
  assert.ok(!flat.includes("/dashboard/admins"));
  const sup = getNavItems(true).map((i) => i.href);
  assert.ok(sup.includes("/dashboard/admins") && sup.includes("/dashboard/danger-zone"));
});

test("active state picks the most specific match", () => {
  const items = getNavItems(true);
  const on = (p: string, s = "") => findActiveItem(p, s, items)?.key;
  assert.equal(on("/dashboard/cabin-orders/deposits"), "cabin-deposits");
  assert.equal(on("/dashboard/cabin-orders/abc-123"), "cabin-orders");
  assert.equal(on("/dashboard/orders/xyz"), "orders");
  assert.equal(on("/dashboard"), "overview");
  assert.equal(on("/dashboard/commissions/ledger"), "commission-ledger");
  assert.equal(on("/dashboard/settings", "?tab=pricing"), "settings");
  const cabinOrders = items.find((i) => i.key === "cabin-orders")!;
  assert.equal(isNavItemActive(cabinOrders, "/dashboard/cabin-orders/deposits", "", items), false);
});

test("breadcrumbs: group → page → detail", () => {
  assert.deepEqual(resolveBreadcrumbs("/dashboard/orders/abc"), [
    { label: "العمليات" },
    { label: "الطلبات", href: "/dashboard/orders" },
    { label: "تفاصيل" },
  ]);
  assert.deepEqual(resolveBreadcrumbs("/dashboard/items/abc/edit"), [
    { label: "الكتالوج" },
    { label: "الأصناف", href: "/dashboard/items" },
    { label: "تعديل" },
  ]);
  assert.deepEqual(resolveBreadcrumbs("/dashboard/items/new"), [
    { label: "الكتالوج" },
    { label: "الأصناف", href: "/dashboard/items" },
    { label: "صنف جديد" },
  ]);
  assert.deepEqual(resolveBreadcrumbs("/dashboard"), [{ label: "لوحة التحكم" }]);
  assert.deepEqual(resolveBreadcrumbs("/dashboard/settings", "?tab=pricing"), [
    { label: "النظام" },
    { label: "الإعدادات", href: "/dashboard/settings" },
    { label: "العمولات والتسعير" },
  ]);
});

test("corrupted or wrong-shaped storage falls back", () => {
  const isArr = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === "string");
  assert.deepEqual(parseStoredJSON("{not json", ["x"], isArr), ["x"]);
  assert.deepEqual(parseStoredJSON('{"a":1}', ["x"], isArr), ["x"]);
  assert.deepEqual(parseStoredJSON(null, [], isArr), []);
  assert.deepEqual(parseStoredJSON('["a"]', [], isArr), ["a"]);
});
```

- [ ] **Step 2: Run it and confirm it fails.** `npm test`. Expected: FAIL, module not found.

- [ ] **Step 3: Implement** `lib/nav/storage.ts`

```ts
export function parseStoredJSON<T>(raw: string | null, fallback: T, guard: (v: unknown) => v is T): T {
  if (raw == null) return fallback;
  try {
    const v: unknown = JSON.parse(raw);
    return guard(v) ? v : fallback;
  } catch {
    return fallback;
  }
}

export function readStored<T>(key: string, fallback: T, guard: (v: unknown) => v is T): T {
  try {
    return parseStoredJSON(localStorage.getItem(key), fallback, guard);
  } catch {
    return fallback;
  }
}

export function writeStored(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable — non-critical */
  }
}
```

- [ ] **Step 4: Implement** `lib/nav/nav-config.ts`

```ts
import type { LucideIcon } from "lucide-react";
import {
  LayoutDashboard, BarChart3, History, ShoppingCart, Receipt, RotateCcw, Wrench, CalendarCheck,
  LifeBuoy, Box, Wallet, BookOpen, Factory, FolderKanban, AlertTriangle, ListTree, ShieldCheck,
  Package, FilePlus2, BadgeCheck, Warehouse, FolderTree, Tags, Percent, BookText, FileText,
  HandCoins, Landmark, PiggyBank, Store, Users, UserCog, Image, Newspaper, Star, Building,
  MapPinned, MessageCircle, Bell, Map, Settings, Skull, Plus, Building2, MessageSquare, TrendingUp,
  MapPin, Cog, LineChart,
} from "lucide-react";

export type NavGroupKey =
  | "home" | "operations" | "cabins" | "projects" | "catalog" | "finance" | "accounts" | "content" | "system";

export interface NavGroup { key: NavGroupKey; label: string }

export interface NavItem {
  key: string;
  label: string;
  href: string;
  icon: LucideIcon;
  group: NavGroupKey;
  keywords?: string[];
  superAdminOnly?: boolean;
  /** "palette" = reachable via Cmd+K / breadcrumbs only (settings tabs, create pages, sub-reports). */
  placement: "sidebar" | "palette";
  kind: "page" | "action";
  /** Live count shown on the sidebar item. */
  badge?: "serviceActions";
}

export const NAV_GROUPS: NavGroup[] = [
  { key: "home", label: "الرئيسية" },
  { key: "operations", label: "العمليات" },
  { key: "cabins", label: "الكبائن" },
  { key: "projects", label: "المشاريع" },
  { key: "catalog", label: "الكتالوج" },
  { key: "finance", label: "المالية" },
  { key: "accounts", label: "الحسابات" },
  { key: "content", label: "المحتوى" },
  { key: "system", label: "النظام" },
];

const D = "/dashboard";
const page = (
  key: string, label: string, path: string, icon: LucideIcon, group: NavGroupKey,
  extra: Partial<NavItem> = {},
): NavItem => ({ key, label, href: `${D}${path}`, icon, group, placement: "sidebar", kind: "page", ...extra });
const hidden = (key: string, label: string, path: string, icon: LucideIcon, group: NavGroupKey, extra: Partial<NavItem> = {}) =>
  page(key, label, path, icon, group, { placement: "palette", ...extra });
const action = (key: string, label: string, path: string, group: NavGroupKey, keywords: string[] = []) =>
  page(key, label, path, Plus, group, { placement: "palette", kind: "action", keywords: ["جديد", "إضافة", ...keywords] });

export const NAV_ITEMS: NavItem[] = [
  // الرئيسية
  page("overview", "لوحة التحكم", "", LayoutDashboard, "home", { keywords: ["الرئيسية", "home"] }),
  page("analytics", "التحليلات", "/analytics", BarChart3, "home", { keywords: ["إحصائيات", "تقارير"] }),
  page("activity", "سجل النشاط", "/activity", History, "home", { keywords: ["لوج", "سجل"] }),
  // العمليات
  page("orders", "الطلبات", "/orders", ShoppingCart, "operations", { keywords: ["أوردر", "orders"] }),
  page("order-deposits", "عربون طلبات الأصناف", "/order-deposits", Receipt, "operations", { keywords: ["دفعة مقدمة", "تحويل"] }),
  page("returns", "المرتجعات", "/returns", RotateCcw, "operations", { keywords: ["استرجاع", "استبدال"] }),
  hidden("returns-analytics", "تحليلات المرتجعات", "/returns/analytics", LineChart, "operations"),
  page("service-requests", "طلبات الخدمة", "/service-requests", Wrench, "operations", { keywords: ["تركيب", "معاينة"], badge: "serviceActions" }),
  page("maintenance", "عقود الصيانة", "/maintenance", CalendarCheck, "operations", { keywords: ["اشتراك", "زيارات"] }),
  page("support", "الدعم", "/support", LifeBuoy, "operations", { keywords: ["تذاكر", "شكاوى"] }),
  // الكبائن
  page("cabin-orders", "طلبات الكبائن", "/cabin-orders", Box, "cabins", { keywords: ["كابينة"] }),
  page("cabin-deposits", "عربون الكبائن", "/cabin-orders/deposits", Wallet, "cabins"),
  page("cabin-catalog", "كتالوج الكبائن", "/cabin-catalog", BookOpen, "cabins", { keywords: ["تشطيبات", "خامات"] }),
  page("cabin-manufacturers", "مصانع الكبائن", "/cabin-manufacturers", Factory, "cabins", { keywords: ["مصنع"] }),
  // المشاريع
  page("projects", "المشاريع", "/projects", FolderKanban, "projects", { keywords: ["عروض أسعار"] }),
  page("project-signals", "مؤشرات المخاطر", "/projects/signals", AlertTriangle, "projects"),
  page("bom-patterns", "قوالب قوائم المواد", "/bom-patterns", ListTree, "projects", { keywords: ["BOM", "بوم"] }),
  page("bom-coverage", "تغطية قوائم المواد", "/bom-patterns/coverage", ShieldCheck, "projects", { keywords: ["BOM"] }),
  // الكتالوج
  page("items", "الأصناف", "/items", Package, "catalog", { keywords: ["منتجات", "قطع غيار"] }),
  page("item-requests", "طلبات إضافة الأصناف", "/item-requests", FilePlus2, "catalog"),
  page("pending-review", "مراجعة الأسعار", "/listings/pending-review", BadgeCheck, "catalog", { keywords: ["عروض الموردين"] }),
  page("stock", "المخزون", "/stock", Warehouse, "catalog"),
  page("categories", "التصنيفات", "/categories", FolderTree, "catalog", { keywords: ["فئات"] }),
  page("brands", "العلامات التجارية", "/brands", Tags, "catalog", { keywords: ["ماركات", "براندات"] }),
  // المالية
  page("commissions", "سجلات العمولات", "/commissions", Percent, "finance"),
  page("commission-ledger", "دفتر العمولات", "/commissions/ledger", BookText, "finance"),
  page("invoices", "الفواتير", "/invoices", FileText, "finance"),
  page("supplier-payouts", "مستحقات الموردين", "/commissions/supplier-payouts", HandCoins, "finance"),
  page("trader-balances", "أرصدة التجار", "/financial/traders", Landmark, "finance", { keywords: ["الشؤون المالية"] }),
  page("wallets", "محافظ العملاء", "/wallet", PiggyBank, "finance", { keywords: ["رصيد"] }),
  // الحسابات
  page("traders", "التجار", "/traders", Store, "accounts", { keywords: ["موردين"] }),
  page("users", "المستخدمون", "/users", Users, "accounts", { keywords: ["عملاء"] }),
  page("admins", "حسابات المسؤولين", "/admins", UserCog, "accounts", { superAdminOnly: true }),
  // المحتوى
  page("banners", "البانرات", "/banners", Image, "content"),
  page("blogs", "المدونة", "/blogs", Newspaper, "content", { keywords: ["مقالات"] }),
  page("blog-categories", "تصنيفات المقالات", "/blog-categories", FolderTree, "content"),
  page("reviews", "تقييمات العملاء", "/reviews", Star, "content"),
  page("completed-projects", "مشاريع نفذناها", "/completed-projects", Building, "content", { keywords: ["أعمالنا"] }),
  page("sections", "المناطق", "/sections", MapPinned, "content"),
  // النظام
  page("whatsapp", "واتساب", "/whatsapp", MessageCircle, "system"),
  page("notifications", "الإشعارات", "/notifications", Bell, "system"),
  page("service-coverage", "تغطية المحافظات", "/service-coverage", Map, "system"),
  page("settings", "الإعدادات", "/settings", Settings, "system"),
  page("danger-zone", "منطقة الخطر", "/danger-zone", Skull, "system", { superAdminOnly: true }),
  // Settings tabs (palette only)
  hidden("settings-contact", "التواصل والسوشيال", "/settings?tab=contact", MessageSquare, "system", { keywords: ["إعدادات"] }),
  hidden("settings-company", "بيانات الشركة", "/settings?tab=company", Building2, "system", { keywords: ["إعدادات"] }),
  hidden("settings-pricing", "العمولات والتسعير", "/settings?tab=pricing", TrendingUp, "system", { keywords: ["إعدادات", "هامش"] }),
  hidden("settings-deposits", "إعدادات العربون", "/settings?tab=deposits", Receipt, "system", { keywords: ["إعدادات"] }),
  hidden("settings-shipping", "الشحن", "/settings?tab=shipping", MapPin, "system", { keywords: ["إعدادات", "توصيل"] }),
  hidden("settings-services", "الخدمات", "/settings?tab=services", Wrench, "system", { keywords: ["إعدادات"] }),
  hidden("settings-system", "إعدادات النظام", "/settings?tab=system", Cog, "system", { keywords: ["إعدادات"] }),
  // Quick actions (palette only)
  action("new-item", "صنف جديد", "/items/new", "catalog"),
  action("new-trader", "تاجر جديد", "/traders/new", "accounts", ["مورد"]),
  action("new-banner", "بانر جديد", "/banners/new", "content"),
  action("new-blog", "مقال جديد", "/blogs/new", "content"),
  action("new-bom-pattern", "قالب قائمة مواد جديد", "/bom-patterns/new", "projects", ["BOM"]),
  action("new-cabin-manufacturer", "مصنع كبائن جديد", "/cabin-manufacturers/new", "cabins"),
  action("new-category", "تصنيف جديد", "/categories/new", "catalog"),
  action("new-brand", "علامة تجارية جديدة", "/brands/new", "catalog"),
  action("new-section", "منطقة جديدة", "/sections/new", "content"),
];

/** Legacy routes that only redirect to a settings tab. */
export const REDIRECT_STUBS = [`${D}/settings/company`, `${D}/settings/system`, `${D}/shipping-rates`];

export function getNavItems(isSuperAdmin: boolean): NavItem[] {
  return NAV_ITEMS.filter((i) => !i.superAdminOnly || isSuperAdmin);
}

export function getSidebarGroups(isSuperAdmin: boolean) {
  const items = getNavItems(isSuperAdmin).filter((i) => i.placement === "sidebar");
  return NAV_GROUPS.map((group) => ({ group, items: items.filter((i) => i.group === group.key) }))
    .filter((g) => g.items.length > 0);
}

function pathMatches(itemPath: string, pathname: string): boolean {
  if (itemPath === D) return pathname === D;
  return pathname === itemPath || pathname.startsWith(itemPath + "/");
}

/**
 * Longest matching path wins. Actions and ?tab= entries never activate: the
 * settings page stays highlighted and resolveBreadcrumbs adds the tab label.
 * `search` is accepted for API symmetry with resolveBreadcrumbs.
 */
export function findActiveItem(pathname: string, _search: string, items: NavItem[]): NavItem | undefined {
  let best: NavItem | undefined;
  let bestLen = -1;
  for (const item of items) {
    if (item.kind === "action" || item.href.includes("?")) continue;
    if (!pathMatches(item.href, pathname)) continue;
    if (item.href.length > bestLen) { best = item; bestLen = item.href.length; }
  }
  return best;
}

export function isNavItemActive(item: NavItem, pathname: string, search: string, items: NavItem[]): boolean {
  return findActiveItem(pathname, search, items)?.key === item.key;
}

export interface Crumb { label: string; href?: string }

export function resolveBreadcrumbs(pathname: string, search = ""): Crumb[] {
  const items = NAV_ITEMS;
  const active = findActiveItem(pathname, search, items);
  if (!active) return [];
  if (active.key === "overview") return [{ label: active.label }];
  const group = NAV_GROUPS.find((g) => g.key === active.group)!;
  const crumbs: Crumb[] = [{ label: group.label }];
  const rest = pathname.slice(active.href.length).split("/").filter(Boolean);
  const tab = new URLSearchParams(search).get("tab");
  const tabItem = tab ? items.find((i) => i.href === `${active.href}?tab=${tab}`) : undefined;
  if (rest.length === 0 && !tabItem) {
    crumbs.push({ label: active.label });
    return crumbs;
  }
  crumbs.push({ label: active.label, href: active.href });
  if (tabItem) crumbs.push({ label: tabItem.label });
  else if (rest[0] === "new") {
    const create = items.find((i) => i.kind === "action" && i.href === `${active.href}/new`);
    crumbs.push({ label: create?.label ?? "إضافة" });
  } else if (rest[rest.length - 1] === "edit") crumbs.push({ label: "تعديل" });
  else crumbs.push({ label: "تفاصيل" });
  return crumbs;
}
```

- [ ] **Step 5: Run tests.** `npm test`. Expected: PASS. If an icon name doesn't exist in the installed lucide version, `tsc` will flag it. Swap in the nearest existing icon (check with `grep -o "export { default as Skull" node_modules/lucide-react/dist/lucide-react.d.ts`).

- [ ] **Step 6: Commit**

```bash
git add lib/nav
git commit -m "feat(admin): single-source nav model with groups, active state, breadcrumbs

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Admin primitive kit

**Files:**
- Create: `frontend-admin/components/admin/{page-header,section,stat-card,empty-state,error-state,loading-state,status-badge,money,date-text,filter-tabs,search-input,responsive-table,pagination,confirm-dialog,prompt-dialog,info-row,index}.tsx|ts`
- Create: `frontend-admin/lib/use-async.ts`
- Create: `frontend-admin/app/dashboard/loading.tsx`, `frontend-admin/app/dashboard/error.tsx`

**Interfaces:**
- Consumes: `Tone`, `getStatusTone`, `TONE_SOFT_CLASSES`, `TONE_TEXT_CLASSES` (`@/lib/status/status-tones`); `formatMoney`, `formatNumber`, `formatDateText`, `formatRelativeTime` (`@/lib/format/format`); `arabicLabel`, `arabicErrorMessage` (`@/lib/i18n`).
- Produces (all from `@/components/admin`):
  - The trader component APIs unchanged, except where listed below: `PageHeader`, `Section`, `StatCard`, `EmptyState`, `ErrorState`, `LoadingState`, `Money`, `DateText`, `FilterTabs`, `SegmentedControl`, `SearchInput`, `ResponsiveTable`, `ResponsiveColumn`, `ConfirmDialog`, `useConfirm`, `InfoRow`, `InfoList`.
  - `StatusBadge({ status, label?, tone?, className? })`. The label defaults to `arabicLabel(status)` and the tone defaults to `getStatusTone(status)`.
  - `Pagination({ page, pageSize, total, onPageChange, onPageSizeChange?, pageSizeOptions? = [10, 20, 50] })`
  - `usePrompt(): { prompt(opts: PromptOptions): Promise<string | null>; dialog: ReactNode }` with `PromptOptions = { title; description?; label; placeholder?; defaultValue?; confirmLabel?; required? = true; multiline?; validate?: (v: string) => string | null }`
  - `useAsync<T>(fn: () => Promise<T>, deps: unknown[]): { data: T | undefined; error: unknown; loading: boolean; reload(): Promise<void>; setData(d: T): void }` from `@/lib/use-async`.

- [ ] **Step 1: Copy the trader primitives**

```bash
mkdir -p components/admin
for f in page-header section stat-card empty-state error-state loading-state status-badge money date-text filter-tabs search-input responsive-table confirm-dialog info-row; do
  cp ../frontend-trader/components/portal/$f.tsx components/admin/$f.tsx
done
```

- [ ] **Step 2: Remove the i18n coupling.** In every copied file, delete `import { useI18n … } from "@/lib/i18n"` and the `const { t, locale } = useI18n()` lines, then replace the references with these exact strings:

| Trader reference | Admin replacement |
|---|---|
| `t.common.copied` | `"تم النسخ"` |
| `t.common.copy` | `"نسخ"` |
| `t.common.filter` | `"تصفية"` |
| `t.common.notAvailable` | `"—"` |
| `t.common.optional` | `"اختياري"` |
| `t.common.retry` | `"إعادة المحاولة"` |
| `t.common.searchPlaceholder` | `"ابحث…"` |
| `t.common.status` | `"الحالة"` |
| `t.common.total` | `"الإجمالي"` |
| `t.errors.loadTitle` | `"تعذّر تحميل البيانات"` |
| `t.errors.loadDescription` | `"حدثت مشكلة أثناء تحميل الصفحة. أعد المحاولة بعد قليل."` |
| `t.ui.back` | `"رجوع"` |
| `t.ui.cancel` | `"إلغاء"` |
| `t.ui.clearSearch` | `"مسح البحث"` |
| `t.ui.confirm` | `"تأكيد"` |
| `t.ui.confirmTitle` | `"هل أنت متأكد؟"` |
| `t.ui.loading` | `"جاري التحميل…"` |
| `t.ui.reasonLabel` | `"السبب"` |
| `t.ui.reasonPlaceholder` | `"اكتب السبب…"` |
| `t.ui.searchLabel` | `"بحث"` |
| `t.validation.reasonRequired` | `"السبب مطلوب"` |
| `t.status.unknown` | `"غير معروف"` |

Also replace these calls:
- `formatCurrency(x, locale)` → `formatMoney(x)`
- `formatNumber(x, locale)` → `formatNumber(x)` from `@/lib/format/format`
- `formatDate(v, { locale, withTime })` → `formatDateText(v, { withTime })`
- `formatRelativeTime(d, locale)` → `formatRelativeTime(d)`
- `getErrorMessage(error, t, fallback)` → `arabicErrorMessage(error?.response?.data?.message ?? (error as Error)?.message, error?.response?.status) || fallback`, with `error` typed `any` locally.
- Swap any `./tone` import for `@/lib/status/status-tones`.
- Remove JSDoc examples that mention `t.listings…` / `t.orders…`, and write Arabic literal examples in their place.

- [ ] **Step 3: Rewrite `status-badge.tsx` for admin.** The trader version is typed against its i18n namespace; replace the whole file with:

```tsx
"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { arabicLabel } from "@/lib/i18n";
import { getStatusTone, TONE_SOFT_CLASSES, type Tone } from "@/lib/status/status-tones";

export interface StatusBadgeProps {
  status: string | null | undefined;
  /** Override the Arabic label (defaults to lib/i18n arabicLabel). */
  label?: React.ReactNode;
  /** Override the tone (defaults to the shared status-tones map). */
  tone?: Tone;
  /** Leading dot — on by default; turn off inside dense tables if needed. */
  dot?: boolean;
  className?: string;
}

/** The only way to render a backend status in the admin. Unknown values render raw, neutral. */
export function StatusBadge({ status, label, tone, dot = true, className }: StatusBadgeProps) {
  const t = tone ?? getStatusTone(status);
  return (
    <span
      className={cn(
        "inline-flex w-fit shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold",
        TONE_SOFT_CLASSES[t],
        className,
      )}
    >
      {dot && <span aria-hidden className="size-1.5 rounded-full bg-current opacity-70" />}
      {label ?? (status ? arabicLabel(status) : "—")}
    </span>
  );
}
```

- [ ] **Step 4: Write `pagination.tsx`**

```tsx
"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatNumber } from "@/lib/format/format";
import { cn } from "@/lib/utils";

export interface PaginationProps {
  page: number; // 1-based
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (size: number) => void;
  pageSizeOptions?: number[];
  className?: string;
}

/** "عرض ١–٢٠ من ٣٤٠" + prev/next + optional page size. Renders nothing when total is 0. */
export function Pagination({
  page, pageSize, total, onPageChange, onPageSizeChange, pageSizeOptions = [10, 20, 50], className,
}: PaginationProps) {
  if (total <= 0) return null;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(Math.max(1, page), pages);
  const from = (current - 1) * pageSize + 1;
  const to = Math.min(current * pageSize, total);
  return (
    <nav aria-label="التنقل بين الصفحات" className={cn("flex flex-wrap items-center justify-between gap-3 text-sm", className)}>
      <p className="text-muted-foreground numeric">
        عرض {formatNumber(from)}–{formatNumber(to)} من {formatNumber(total)}
      </p>
      <div className="flex items-center gap-2">
        {onPageSizeChange && (
          <Select value={String(pageSize)} onValueChange={(v) => onPageSizeChange(Number(v))}>
            <SelectTrigger className="h-9 w-[84px]" aria-label="عدد الصفوف في الصفحة"><SelectValue /></SelectTrigger>
            <SelectContent>
              {pageSizeOptions.map((n) => <SelectItem key={n} value={String(n)}>{formatNumber(n)}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
        <Button variant="outline" size="icon-sm" onClick={() => onPageChange(current - 1)} disabled={current <= 1} aria-label="الصفحة السابقة">
          <ChevronRight className="rtl:rotate-0 ltr:rotate-180" />
        </Button>
        <span className="min-w-16 text-center numeric">{formatNumber(current)} / {formatNumber(pages)}</span>
        <Button variant="outline" size="icon-sm" onClick={() => onPageChange(current + 1)} disabled={current >= pages} aria-label="الصفحة التالية">
          <ChevronLeft className="rtl:rotate-0 ltr:rotate-180" />
        </Button>
      </div>
    </nav>
  );
}
```

- [ ] **Step 5: Write `prompt-dialog.tsx`**

```tsx
"use client";

import * as React from "react";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export interface PromptOptions {
  title: React.ReactNode;
  description?: React.ReactNode;
  label: React.ReactNode;
  placeholder?: string;
  defaultValue?: string;
  confirmLabel?: React.ReactNode;
  required?: boolean;
  multiline?: boolean;
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
  validate?: (value: string) => string | null;
}

/**
 * Replacement for window.prompt. Resolves the trimmed value, or null on cancel.
 *   const { prompt, dialog } = usePrompt();
 *   const reason = await prompt({ title: "رفض الإيصال", label: "سبب الرفض" });
 *   return <>{…}{dialog}</>;
 */
export function usePrompt() {
  const [state, setState] = React.useState<(PromptOptions & { resolve: (v: string | null) => void }) | null>(null);
  const [value, setValue] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const id = React.useId();

  const prompt = React.useCallback((opts: PromptOptions) => new Promise<string | null>((resolve) => {
    setValue(opts.defaultValue ?? "");
    setError(null);
    setState({ required: true, ...opts, resolve });
  }), []);

  const close = (result: string | null) => {
    state?.resolve(result);
    setState(null);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!state) return;
    const v = value.trim();
    if (state.required && !v) return setError("هذا الحقل مطلوب");
    const msg = state.validate?.(v) ?? null;
    if (msg) return setError(msg);
    close(v);
  };

  const dialog = (
    <Dialog open={!!state} onOpenChange={(o) => { if (!o) close(null); }}>
      <DialogContent className="sm:max-w-md">
        {state && (
          <form onSubmit={submit} className="space-y-4">
            <DialogHeader>
              <DialogTitle>{state.title}</DialogTitle>
              {state.description && <DialogDescription>{state.description}</DialogDescription>}
            </DialogHeader>
            <div className="space-y-2">
              <Label htmlFor={id}>{state.label}</Label>
              {state.multiline ? (
                <Textarea id={id} autoFocus value={value} placeholder={state.placeholder}
                  onChange={(e) => { setValue(e.target.value); setError(null); }} aria-invalid={!!error} />
              ) : (
                <Input id={id} autoFocus value={value} placeholder={state.placeholder} inputMode={state.inputMode}
                  onChange={(e) => { setValue(e.target.value); setError(null); }} aria-invalid={!!error} />
              )}
              {error && <p role="alert" className="text-xs font-medium text-destructive">{error}</p>}
            </div>
            <DialogFooter className="gap-2">
              <Button type="button" variant="outline" onClick={() => close(null)}>إلغاء</Button>
              <Button type="submit">{state.confirmLabel ?? "تأكيد"}</Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );

  return { prompt, dialog };
}
```

- [ ] **Step 6: Write `lib/use-async.ts`**

```ts
"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * One fetch → loading / error / data shape for every page.
 * Stale responses from an earlier deps value are dropped.
 *   const { data, error, loading, reload } = useAsync(() => apiClient.getOrders(), []);
 */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | undefined>(undefined);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const seq = useRef(0);
  const fnRef = useRef(fn);
  fnRef.current = fn;

  const reload = useCallback(async () => {
    const mine = ++seq.current;
    setLoading(true);
    setError(null);
    try {
      const result = await fnRef.current();
      if (mine === seq.current) setData(result);
    } catch (e) {
      if (mine === seq.current) setError(e);
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  }, []);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void reload(); }, deps);

  return { data, error, loading, reload, setData };
}
```

- [ ] **Step 7: Write the barrel `components/admin/index.ts`**

```ts
/** Admin building blocks. Import from "@/components/admin". Rules: ADMIN_DESIGN_SYSTEM.md. */
export { PageHeader, type PageHeaderProps } from "./page-header";
export { Section, type SectionProps } from "./section";
export { StatCard, type StatCardProps } from "./stat-card";
export { EmptyState, type EmptyStateProps } from "./empty-state";
export { ErrorState, type ErrorStateProps } from "./error-state";
export { LoadingState, type LoadingStateProps, type LoadingVariant } from "./loading-state";
export { StatusBadge, type StatusBadgeProps } from "./status-badge";
export { Money, type MoneyProps } from "./money";
export { DateText, type DateTextProps } from "./date-text";
export { FilterTabs, SegmentedControl, type FilterTabsProps, type FilterOption } from "./filter-tabs";
export { SearchInput, type SearchInputProps } from "./search-input";
export { ResponsiveTable, type ResponsiveTableProps, type ResponsiveColumn } from "./responsive-table";
export { Pagination, type PaginationProps } from "./pagination";
export { ConfirmDialog, useConfirm, type ConfirmDialogProps, type ConfirmOptions, type ConfirmResult } from "./confirm-dialog";
export { usePrompt, type PromptOptions } from "./prompt-dialog";
export { InfoRow, InfoList, type InfoRowProps } from "./info-row";
export { TONE_SOFT_CLASSES, TONE_TEXT_CLASSES, getStatusTone, type Tone } from "@/lib/status/status-tones";
```

If a copied component imports `./interpolated`, inline what it needs and don't copy `interpolated.tsx`, because admin has no message templates. If a copied file's export list differs from what the barrel names, align the barrel to the file and don't invent exports.

- [ ] **Step 8: Route-level states**

`app/dashboard/loading.tsx`:

```tsx
import { LoadingState } from "@/components/admin";

export default function Loading() {
  return <LoadingState variant="page" />;
}
```

`app/dashboard/error.tsx`:

```tsx
"use client";

import { useEffect } from "react";
import { ErrorState } from "@/components/admin";

export default function DashboardError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <div className="py-10">
      <ErrorState
        title="حدث خطأ غير متوقع في هذه الصفحة"
        description="تم تسجيل المشكلة. أعد المحاولة، وإن تكررت تواصل مع الدعم الفني."
        onRetry={reset}
      />
    </div>
  );
}
```

(Use the trader `ErrorState` retry prop name. If it is not `onRetry`, use the actual name.)

- [ ] **Step 9: Verify there are no forbidden patterns, then type-check**

```bash
grep -rnE "useI18n|@/lib/i18n/|\b(ml|mr|pl|pr)-[0-9]|\b(left|right)-[0-9]|text-(left|right)|#[0-9a-fA-F]{3,6}\b|(slate|gray|blue|green|red|orange|purple)-[0-9]{2,3}" components/admin lib/use-async.ts app/dashboard/loading.tsx app/dashboard/error.tsx && echo "FIX THESE" || echo clean
npx tsc --noEmit && npm run lint
```

Expected: `clean`; tsc and lint pass.

- [ ] **Step 10: Commit**

```bash
git add components/admin lib/use-async.ts app/dashboard/loading.tsx app/dashboard/error.tsx
git commit -m "feat(admin): primitive kit (page header, responsive table, states, confirm/prompt, pagination)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: Shell

**Files:**
- Create: `frontend-admin/components/shell/{ThemeToggle,SidebarNav,Sidebar,MobileNav,Topbar,Breadcrumbs,UserMenu,NotificationBell,AdminGate,SkipLink}.tsx`, `frontend-admin/components/shell/use-nav-badges.ts`
- Modify: `frontend-admin/app/dashboard/layout.tsx` (full rewrite, about 60 lines)

**Interfaces:**
- Consumes: `getSidebarGroups`, `findActiveItem`, `getNavItems`, `resolveBreadcrumbs`, `NavGroupKey` (Task 4); `readStored`, `writeStored` (Task 4); `useTheme` (Task 1); `DropdownMenu*`, `Tooltip*` (Task 2); `useAuthStore` (`@/lib/store/auth.store`), with fields `user`, `isAuthenticated`, `isAdmin()`, `isSuperAdmin()`, `logout(): Promise<boolean>`; `apiClient.getUnreadNotificationsCount()`, `apiClient.getServiceRequestActionCount()`; `MontraMark`, `MontraLogo` (`@/components/brand/MontraLogo`).
- Produces: `<Sidebar />`, `<MobileNav open onOpenChange />`, `<Topbar onOpenMenu onOpenPalette />`, `<AdminGate>{children}</AdminGate>`, `useNavBadges(): { serviceActions: number; unread: number; refresh(): void }`. Task 7 mounts `<CommandPalette open onOpenChange />` in the layout.

- [ ] **Step 1: Before rewriting, read the current `app/dashboard/layout.tsx` in full** and note exactly:
  - the auth redirect behaviour (it returns `null` when not authenticated or not admin; check whether a redirect happens elsewhere, e.g. `components/providers/auth-provider.tsx`);
  - the polling interval for counts (44220 ms);
  - the logout toast text;
  - `<NotificationAlerts />` placement;
  - what the notification bell links to.

  All of it must be preserved.

- [ ] **Step 2: `use-nav-badges.ts`.** Move the two count loaders and the interval here verbatim. Wrap them in a hook that returns `{ serviceActions, unread, refresh }`, and start polling only when `isAuthenticated && isAdmin()`. Errors are swallowed to `console.error`, as they are today.

- [ ] **Step 3: `ThemeToggle.tsx`**

```tsx
"use client";

import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTheme } from "@/lib/theme/theme";

export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  const label = theme === "dark" ? "الوضع الفاتح" : "الوضع الداكن";
  return (
    <Button variant="ghost" size="icon" onClick={toggleTheme} aria-label={label} title={label}>
      {theme === "dark" ? <Sun /> : <Moon />}
    </Button>
  );
}
```

- [ ] **Step 4: `SidebarNav.tsx`.** This is shared by the desktop sidebar and the mobile drawer.

```tsx
"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { findActiveItem, getNavItems, getSidebarGroups, type NavGroupKey } from "@/lib/nav/nav-config";
import { readStored, writeStored } from "@/lib/nav/storage";
import { useAuthStore } from "@/lib/store/auth.store";
import { useNavBadges } from "./use-nav-badges";

const NAV_KEY = "montra-admin-nav";
const isKeyList = (v: unknown): v is NavGroupKey[] => Array.isArray(v) && v.every((x) => typeof x === "string");

export function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const { isSuperAdmin } = useAuthStore();
  const superAdmin = isSuperAdmin();
  const groups = useMemo(() => getSidebarGroups(superAdmin), [superAdmin]);
  const active = findActiveItem(pathname, search, getNavItems(superAdmin));
  const { serviceActions } = useNavBadges();

  // Collapsed groups persist; the group holding the active page is always open.
  const [collapsed, setCollapsed] = useState<NavGroupKey[]>([]);
  useEffect(() => { setCollapsed(readStored(NAV_KEY, [], isKeyList)); }, []);
  const toggle = (key: NavGroupKey) => setCollapsed((prev) => {
    const next = prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key];
    writeStored(NAV_KEY, next);
    return next;
  });

  return (
    <nav aria-label="القائمة الرئيسية" className="space-y-4 px-3 py-4">
      {groups.map(({ group, items }) => {
        const holdsActive = items.some((i) => i.key === active?.key);
        const open = holdsActive || !collapsed.includes(group.key);
        const listId = `nav-${group.key}`;
        return (
          <div key={group.key}>
            <button
              type="button"
              onClick={() => toggle(group.key)}
              aria-expanded={open}
              aria-controls={listId}
              className="flex w-full items-center justify-between rounded-md px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground hover:text-foreground"
            >
              {group.label}
              <ChevronDown className={cn("size-3.5 transition-transform", !open && "rtl:rotate-90 ltr:-rotate-90")} />
            </button>
            {open && (
              <ul id={listId} className="mt-1 space-y-0.5">
                {items.map((item) => {
                  const isActive = item.key === active?.key;
                  const Icon = item.icon;
                  const count = item.badge === "serviceActions" ? serviceActions : 0;
                  return (
                    <li key={item.key}>
                      <Link
                        href={item.href}
                        onClick={onNavigate}
                        aria-current={isActive ? "page" : undefined}
                        className={cn(
                          "group flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                          isActive
                            ? "bg-accent text-accent-foreground"
                            : "text-muted-foreground hover:bg-muted hover:text-foreground",
                        )}
                      >
                        <Icon className={cn("size-4 shrink-0", isActive ? "text-primary" : "text-muted-foreground group-hover:text-foreground")} />
                        <span className="truncate">{item.label}</span>
                        {count > 0 && (
                          <span className="ms-auto rounded-full bg-warning px-1.5 text-[11px] font-bold leading-5 text-warning-foreground numeric">
                            {count > 99 ? "99+" : count}
                          </span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        );
      })}
    </nav>
  );
}
```

If `text-warning-foreground` isn't a token in `globals.css`, use `text-white`. That is the single permitted exception: white text on a solid semantic fill.

- [ ] **Step 5: `Sidebar.tsx`, `MobileNav.tsx`, `SkipLink.tsx`**

```tsx
// Sidebar.tsx
"use client";
import { Suspense } from "react";
import { MontraLogo } from "@/components/brand/MontraLogo";
import { SidebarNav } from "./SidebarNav";

export function SidebarBrand() {
  return (
    <div className="flex h-16 shrink-0 items-center border-b border-border px-5">
      <MontraLogo size="sm" descriptor="لوحة الإدارة" />
    </div>
  );
}

export function Sidebar() {
  return (
    <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-e border-border bg-card lg:flex">
      <SidebarBrand />
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <Suspense><SidebarNav /></Suspense>
      </div>
    </aside>
  );
}
```

```tsx
// MobileNav.tsx
"use client";
import { Suspense } from "react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { SidebarBrand } from "./Sidebar";
import { SidebarNav } from "./SidebarNav";

export function MobileNav({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="start-0 top-0 flex h-dvh w-72 max-w-[85vw] translate-x-0 translate-y-0 flex-col gap-0 rounded-none border-e p-0 data-[state=open]:slide-in-from-right rtl:data-[state=open]:slide-in-from-right ltr:data-[state=open]:slide-in-from-left lg:hidden"
      >
        <DialogTitle className="sr-only">القائمة</DialogTitle>
        <SidebarBrand />
        <div className="min-h-0 flex-1 overflow-y-auto">
          <Suspense><SidebarNav onNavigate={() => onOpenChange(false)} /></Suspense>
        </div>
      </DialogContent>
    </Dialog>
  );
}
```

`DialogContent` in the trader kit centres itself with `left-[50%] translate-x-[-50%]`, so check that the classes above override it. If they don't (because of tailwind-merge ordering against `left-*`), add `!start-0 !left-auto rtl:!right-0 ltr:!left-0 !translate-x-0`. Confirm in the browser in Task 9 that the drawer is flush to the right edge in RTL.

```tsx
// SkipLink.tsx
export function SkipLink() {
  return (
    <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground">
      تخطَّ إلى المحتوى
    </a>
  );
}
```

- [ ] **Step 6: `Breadcrumbs.tsx`**

```tsx
"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { Fragment } from "react";
import { resolveBreadcrumbs } from "@/lib/nav/nav-config";

export function Breadcrumbs() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const crumbs = resolveBreadcrumbs(pathname, search ? `?${search}` : "");
  if (crumbs.length === 0) return null;
  const last = crumbs[crumbs.length - 1];
  return (
    <nav aria-label="مسار التنقل" className="min-w-0">
      <p className="truncate text-sm font-semibold sm:hidden">{last.label}</p>
      <ol className="hidden items-center gap-1.5 text-sm sm:flex">
        {crumbs.map((c, i) => (
          <Fragment key={i}>
            {i > 0 && <ChevronLeft aria-hidden className="size-3.5 text-muted-foreground ltr:rotate-180" />}
            <li className={i === crumbs.length - 1 ? "font-semibold text-foreground" : "text-muted-foreground"}>
              {c.href && i < crumbs.length - 1
                ? <Link href={c.href} className="hover:text-foreground">{c.label}</Link>
                : <span aria-current={i === crumbs.length - 1 ? "page" : undefined}>{c.label}</span>}
            </li>
          </Fragment>
        ))}
      </ol>
    </nav>
  );
}
```

- [ ] **Step 7: `NotificationBell.tsx` and `UserMenu.tsx`**

NotificationBell: a ghost icon `Button` with `Bell`. It links to the same destination as today's bell (from Step 1) and shows the badge from `useNavBadges().unread`. Position the badge with `-top-0.5 -end-0.5`, never `-right-1`. Its `aria-label` is `` `الإشعارات${unread ? ` (${unread} غير مقروءة)` : ""}` ``.

UserMenu:

```tsx
"use client";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { LogOut, Moon, Sun, UserCog } from "lucide-react";
import { toast } from "react-hot-toast";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuthStore } from "@/lib/store/auth.store";
import { useTheme } from "@/lib/theme/theme";

export function UserMenu() {
  const router = useRouter();
  const { user, logout, isSuperAdmin } = useAuthStore();
  const { theme, toggleTheme } = useTheme();
  const initial = (user?.name || user?.email || "م").trim().charAt(0).toUpperCase();

  const handleLogout = async () => {
    const serverEnded = logout();
    router.push("/login");
    if (!(await serverEnded)) {
      toast.error("تم تسجيل خروجك من هذا الجهاز، لكن تعذر الوصول إلى الخادم لإنهاء الجلسة. قد تظل الجلسة نشطة — أعد تسجيل الخروج عند عودة الاتصال.");
    }
  };

  return (
    <DropdownMenu dir="rtl">
      <DropdownMenuTrigger
        className="flex size-9 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        aria-label="حسابي"
      >
        {initial}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="space-y-0.5">
          <p className="truncate text-sm font-semibold">{user?.name || "مسؤول"}</p>
          <p className="truncate text-xs font-normal text-muted-foreground"><bdi dir="ltr">{user?.email}</bdi></p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {isSuperAdmin() && (
          <DropdownMenuItem asChild>
            <Link href="/dashboard/admins"><UserCog />حسابات المسؤولين</Link>
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onSelect={(e) => { e.preventDefault(); toggleTheme(); }}>
          {theme === "dark" ? <Sun /> : <Moon />}
          {theme === "dark" ? "الوضع الفاتح" : "الوضع الداكن"}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={handleLogout} className="text-destructive focus:text-destructive">
          <LogOut />تسجيل الخروج
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
```

Copy the logout toast text exactly as it appears in the current layout; Step 1 recorded it.

- [ ] **Step 8: `Topbar.tsx`**

```tsx
"use client";
import { Suspense, useEffect, useState } from "react";
import { Menu, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Breadcrumbs } from "./Breadcrumbs";
import { ThemeToggle } from "./ThemeToggle";
import { NotificationBell } from "./NotificationBell";
import { UserMenu } from "./UserMenu";

export function Topbar({ onOpenMenu, onOpenPalette }: { onOpenMenu: () => void; onOpenPalette: () => void }) {
  const [mac, setMac] = useState(false);
  useEffect(() => { setMac(/Mac|iPhone|iPad/.test(navigator.platform)); }, []);
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border bg-card/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-card/80 sm:px-6 lg:px-8">
      <Button variant="ghost" size="icon" className="lg:hidden" onClick={onOpenMenu} aria-label="فتح القائمة">
        <Menu />
      </Button>
      <div className="min-w-0 flex-1"><Suspense><Breadcrumbs /></Suspense></div>
      <button
        type="button"
        onClick={onOpenPalette}
        className="hidden h-9 w-64 items-center gap-2 rounded-md border border-input bg-background px-3 text-sm text-muted-foreground transition-colors hover:border-border-strong md:flex"
      >
        <Search className="size-4" />
        <span className="flex-1 text-start">ابحث أو انتقل إلى…</span>
        <kbd className="rounded border border-border bg-muted px-1.5 font-sans text-[11px]" dir="ltr">{mac ? "⌘K" : "Ctrl K"}</kbd>
      </button>
      <Button variant="ghost" size="icon" className="md:hidden" onClick={onOpenPalette} aria-label="بحث">
        <Search />
      </Button>
      <ThemeToggle />
      <NotificationBell />
      <UserMenu />
    </header>
  );
}
```

- [ ] **Step 9: `AdminGate.tsx`.** Move the guard logic from the old layout unchanged: read `isAuthenticated`, `isAdmin` from `useAuthStore`, return `null` when either fails, and keep any redirect that existed. Then render `children`.

- [ ] **Step 10: Rewrite `app/dashboard/layout.tsx`**

```tsx
"use client";

import { useState } from "react";
import NotificationAlerts from "@/components/NotificationAlerts";
import { AdminGate } from "@/components/shell/AdminGate";
import { Sidebar } from "@/components/shell/Sidebar";
import { MobileNav } from "@/components/shell/MobileNav";
import { Topbar } from "@/components/shell/Topbar";
import { SkipLink } from "@/components/shell/SkipLink";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  return (
    <AdminGate>
      <SkipLink />
      <NotificationAlerts />
      <div className="flex min-h-dvh bg-background">
        <Sidebar />
        <MobileNav open={menuOpen} onOpenChange={setMenuOpen} />
        <div className="flex min-w-0 flex-1 flex-col">
          <Topbar onOpenMenu={() => setMenuOpen(true)} onOpenPalette={() => setPaletteOpen(true)} />
          <main id="main" tabIndex={-1} className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 outline-none sm:px-6 lg:px-8">
            {children}
          </main>
        </div>
      </div>
    </AdminGate>
  );
}
```

Match the `NotificationAlerts` import form (default vs named) to the old layout. `paletteOpen` is wired to `<CommandPalette>` in Task 7. Until then, keep it as-is (lint may flag it as unused; Task 7 resolves that).

- [ ] **Step 11: Verify**

```bash
npx tsc --noEmit && npm run lint && npm run build
grep -rnE "\b(ml|mr|pl|pr)-[0-9]|\b-?(left|right)-[0-9]|text-(left|right)" components/shell && echo FIX || echo clean
```

Then run the app (`npm run dev`, port 3003, with the local backend up). Log in and confirm:
- the sidebar groups render;
- the active item is correct on `/dashboard/cabin-orders/deposits`;
- collapsing a group survives a reload;
- the mobile drawer opens from the right edge at 375px and closes on navigation;
- logout works;
- the service-requests badge shows.

- [ ] **Step 12: Commit**

```bash
git add components/shell app/dashboard/layout.tsx
git commit -m "feat(admin): grouped sidebar, topbar with breadcrumbs, mobile drawer, user menu

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: Command palette

**Files:**
- Create: `frontend-admin/components/shell/CommandPalette.tsx`, `frontend-admin/lib/nav/recent.ts`, `frontend-admin/lib/nav/__tests__/recent.test.ts`
- Modify: `frontend-admin/app/dashboard/layout.tsx`

**Interfaces:**
- Consumes: `getNavItems`, `findActiveItem`, `NAV_GROUPS` (Task 4); `rankByQuery` (Task 3); `readStored`, `writeStored` (Task 4); `CommandDialog*` (Task 2).
- Produces: `pushRecent(list: string[], key: string, max?: number): string[]`, `RECENT_KEY = "montra-admin-recent"`, `<CommandPalette open onOpenChange />`, `useRecentTracking()`.

- [ ] **Step 1: Write the failing test** `lib/nav/__tests__/recent.test.ts`

```ts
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
```

- [ ] **Step 2: Run it and confirm it fails.** `npm test`. Expected: FAIL.

- [ ] **Step 3: Implement** `lib/nav/recent.ts`

```ts
export const RECENT_KEY = "montra-admin-recent";
export const RECENT_MAX = 6;

export function pushRecent(list: string[], key: string, max = RECENT_MAX): string[] {
  return [key, ...list.filter((k) => k !== key)].slice(0, max);
}

export const isStringList = (v: unknown): v is string[] =>
  Array.isArray(v) && v.every((x) => typeof x === "string");
```

- [ ] **Step 4: Run tests.** `npm test`. Expected: PASS.

- [ ] **Step 5: Implement** `components/shell/CommandPalette.tsx`

```tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CornerDownLeft } from "lucide-react";
import {
  CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator,
} from "@/components/ui/command";
import { NAV_GROUPS, findActiveItem, getNavItems, type NavItem } from "@/lib/nav/nav-config";
import { rankByQuery } from "@/lib/nav/arabic-search";
import { readStored, writeStored } from "@/lib/nav/storage";
import { RECENT_KEY, isStringList, pushRecent } from "@/lib/nav/recent";
import { useAuthStore } from "@/lib/store/auth.store";

const groupLabel = (k: NavItem["group"]) => NAV_GROUPS.find((g) => g.key === k)?.label ?? "";

/** Records the active nav page in the recent list on every navigation. */
export function useRecentTracking() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const { isSuperAdmin } = useAuthStore();
  useEffect(() => {
    const active = findActiveItem(pathname, search, getNavItems(isSuperAdmin()));
    if (!active) return;
    writeStored(RECENT_KEY, pushRecent(readStored(RECENT_KEY, [], isStringList), active.key));
  }, [pathname, search, isSuperAdmin]);
}

export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const router = useRouter();
  const { isSuperAdmin } = useAuthStore();
  const items = useMemo(() => getNavItems(isSuperAdmin()), [isSuperAdmin]);
  const [query, setQuery] = useState("");
  const [recent, setRecent] = useState<string[]>([]);

  useRecentTracking();

  // Cmd/Ctrl+K anywhere; "/" when not typing in a field.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement &&
        (e.target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName));
      if ((e.key === "k" || e.key === "K") && (e.metaKey || e.ctrlKey)) { e.preventDefault(); onOpenChange(!open); }
      else if (e.key === "/" && !typing && !open) { e.preventDefault(); onOpenChange(true); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onOpenChange]);

  useEffect(() => {
    if (open) { setQuery(""); setRecent(readStored(RECENT_KEY, [], isStringList)); }
  }, [open]);

  const go = (href: string) => { onOpenChange(false); router.push(href); };

  const ranked = rankByQuery(items, query, (i) => [i.label, ...(i.keywords ?? []), groupLabel(i.group)]);
  const pages = ranked.filter((i) => i.kind === "page");
  const actions = ranked.filter((i) => i.kind === "action");
  const recentItems = query.trim() ? [] :
    recent.map((k) => items.find((i) => i.key === k)).filter((i): i is NavItem => !!i);

  const row = (i: NavItem) => {
    const Icon = i.icon;
    return (
      <CommandItem key={i.key} value={i.key} onSelect={() => go(i.href)} className="gap-3">
        <Icon className="size-4 text-muted-foreground" />
        <span className="flex-1 truncate">{i.label}</span>
        <span className="text-xs text-muted-foreground">{groupLabel(i.group)}</span>
      </CommandItem>
    );
  };

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange} title="بحث سريع">
      {/* We rank ourselves (Arabic-normalised); cmdk's own filter is disabled. */}
      <CommandInput placeholder="ابحث عن صفحة أو إجراء…" value={query} onValueChange={setQuery} />
      <CommandList className="max-h-[60vh]">
        <CommandEmpty>لا توجد نتائج مطابقة.</CommandEmpty>
        {recentItems.length > 0 && (
          <>
            <CommandGroup heading="الأخيرة">{recentItems.map(row)}</CommandGroup>
            <CommandSeparator />
          </>
        )}
        {actions.length > 0 && <CommandGroup heading="إجراءات سريعة">{actions.map(row)}</CommandGroup>}
        {pages.length > 0 && <CommandGroup heading="الصفحات">{pages.map(row)}</CommandGroup>}
      </CommandList>
      <div className="flex items-center gap-3 border-t border-border px-3 py-2 text-[11px] text-muted-foreground">
        <span className="inline-flex items-center gap-1"><CornerDownLeft className="size-3" /> فتح</span>
        <span><kbd dir="ltr">Esc</kbd> إغلاق</span>
      </div>
    </CommandDialog>
  );
}
```

`cmdk` filters by default. Pass `shouldFilter={false}` to the `Command` root, either by adding a `shouldFilter` prop passthrough on `CommandDialog` in `components/ui/command.tsx` and setting it here, or by setting it there permanently, since admin ranks for itself. Because recent items can also appear in Pages, `CommandItem value` must be unique per row. Prefix recents with `value={"recent-" + i.key}` by giving `row` a `prefix` param.

- [ ] **Step 6: Mount it in `app/dashboard/layout.tsx`.** Import `CommandPalette` and render `<Suspense><CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} /></Suspense>` (it uses `useSearchParams`) next to `<MobileNav>`.

- [ ] **Step 7: Verify.** Run `npm test && npx tsc --noEmit && npm run lint && npm run build`. Then in the browser:
  - Ctrl/Cmd+K opens the palette.
  - Typing "اضافه" lists "طلبات إضافة الأصناف".
  - Enter navigates and closes the palette.
  - Recents show after navigating.
  - "/" opens it but not while typing in an input.
  - Esc closes it.
  - An ordinary admin (if a test account exists) does not find "منطقة الخطر".

- [ ] **Step 8: Commit**

```bash
git add components/shell/CommandPalette.tsx components/ui/command.tsx lib/nav/recent.ts lib/nav/__tests__/recent.test.ts app/dashboard/layout.tsx
git commit -m "feat(admin): Cmd+K command palette with Arabic-normalised search and recents

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 8: Written rules

**Files:**
- Create: `frontend-admin/ADMIN_DESIGN_SYSTEM.md`, `frontend-admin/GLOSSARY.md`

- [ ] **Step 1: Write `ADMIN_DESIGN_SYSTEM.md`** with these sections (real content, no placeholders):
  1. **Source of truth.** Tokens are copied from `frontend-trader/app/globals.css`, which comes from `frontend-client`; keep them in sync by hand.
  2. **Colour tokens.** A table of each token and when to use it. `primary` is for brand and active state; `electric` is for at most one main CTA per page, focus rings and "new"; `success`, `warning`, `destructive` and `info` each have `-soft` backgrounds; `muted` is for secondary text and surfaces; `chart-1..5` comes via `CHART_COLORS`.
  3. **Status colours.** The tone rules from `lib/status/status-tones.ts`, with "warning = needs admin action" in bold. Always use `<StatusBadge status=…/>`.
  4. **Page anatomy.** `PageHeader` (title, description, actions), then filters (`FilterTabs`, `SearchInput`, `Select`), then content (`ResponsiveTable` or cards), then `Pagination`. Show `LoadingState` while loading, `ErrorState` with `onRetry` when the main fetch fails, and `EmptyState` with a helpful action when there are no rows. Include a code skeleton using `useAsync`.
  5. **Primitive catalogue.** One line plus a usage snippet for each export of `@/components/admin`.
  6. **Banned patterns**, each with its replacement:
     - raw palette classes and hex → tokens
     - `confirm()` → `useConfirm`
     - `prompt()` → `usePrompt`
     - `alert()` → `toast`
     - physical `ml/mr/pl/pr/left/right/text-left/right` → logical classes
     - raw `<select>`, `<table>` and `<button>` → kit components
     - per-page status maps → `StatusBadge`
     - gradient-clip headings → `PageHeader`
     - full-page spinners → `LoadingState`
     - toast-only load failures → `ErrorState`
  7. **Navigation.** To add a page, add one entry to `lib/nav/nav-config.ts`. The nav test fails if you forget.
  8. **Dark mode.** Use tokens only. Check every new page in both themes.
  9. **Verification checklist for a page.** 375px and 1440px, light and dark, keyboard path, empty/error/loading states.

- [ ] **Step 2: Write `GLOSSARY.md`** covering:
  - **Tone:** professional Egyptian Arabic, addressed to staff. It is clear and polite, with no slang ("تعذّر" not "معرفناش") and no English where an Arabic term exists.
  - **Terms**, in a table of term / use / avoid:

    | Term | Use for | Avoid |
    |---|---|---|
    | الأصناف | catalog items | المنتجات |
    | التجار | trader accounts generally | |
    | الموردون | suppliers of items | |
    | مصانع الكبائن | cabin manufacturers | |
    | العملاء | customers | |
    | الطلب / الطلبات | orders | الأوردر |
    | العربون | deposit | |
    | المستحقات | dues | |
    | العمولة | commission | |
    | عرض السعر | quote | |
    | قائمة المواد | BOM | |
    | المرتجعات | returns | |
    | الإيصال | receipt | |
    | المحفظة | wallet | |

  - **Button verbs:** حفظ، إلغاء، حذف، تأكيد، اعتماد، رفض، إضافة، تعديل، تصدير، استيراد. Destructive confirmations name the object ("حذف الصنف؟").
  - **Formats:** money via `formatMoney` (whole pounds); dates via `DateText`; Arabic digits everywhere; IDs and emails wrapped in `<bdi dir="ltr">`.
  - **Messages:** success is "تم حفظ التغييرات"; failure is "تعذّر حفظ التغييرات" plus the reason from `arabicErrorMessage`.

- [ ] **Step 3: Commit**

```bash
git add ADMIN_DESIGN_SYSTEM.md GLOSSARY.md
git commit -m "docs(admin): design system rules and glossary

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 9: Pilot pages

**Files:**
- Modify: `frontend-admin/app/dashboard/page.tsx` (rewrite)
- Modify: `frontend-admin/app/dashboard/orders/page.tsx` (rewrite)
- Modify: `frontend-admin/app/dashboard/items/page.tsx` (shell of the page only)

**Interfaces:**
- Consumes: the whole `@/components/admin` barrel and `useAsync` (Task 5); existing `apiClient` methods: `getAdminStats()`, `getOrders()`, `updateOrderStatus(id, status)`, `getPendingReviewListings()`, `getItemRequests("PENDING")`, `getAdminReturns({ status, limit: 1 })` → `{ total }`, `getOrderDeposits()`, `getSupportTickets()`, `getServiceRequestActionCount()` → `{ count }`, `getCabinDeposits("RECEIPT_SUBMITTED")`.

- [ ] **Step 1: Dashboard home (`app/dashboard/page.tsx`).** Read the current file and keep the `AdminStats` type. Rebuild it as follows:
  - `PageHeader` with title "لوحة التحكم" and description "نظرة عامة على أداء المنصة وما يحتاج إلى إجراء".
  - **KPI row.** `StatCard`s in a `grid gap-4 sm:grid-cols-2 xl:grid-cols-4` grid, each with its icon and `href`:
    - المستخدمون → `/dashboard/users`
    - التجار النشطون → `/dashboard/traders`
    - الأصناف → `/dashboard/items`
    - الطلبات (orders, with "مدفوعة X · مسلّمة Y" as the sub-line) → `/dashboard/orders`
    - إجمالي الإيرادات (`Money`)
    - العمولات: الإجمالي / المحصّلة / المستحقة (`Money`) → `/dashboard/commissions`
    - طلبات المشاريع → `/dashboard/projects`

    Map every field of the current page; drop nothing.
  - **"تحتاج إجراء" `Section`.** Loads in parallel with `Promise.allSettled` so one failing endpoint never blanks the panel. Each settled-fulfilled count renders a row: icon, label, count badge (warning tone when > 0, neutral when 0), and a link. Rejected counts are omitted.

    | Label | Count source | Link |
    |---|---|---|
    | مراجعة أسعار معلّقة | `(await getPendingReviewListings()).length` (if the response is `{ data }`, use `.data.length`; check the shape in `app/dashboard/listings/pending-review/page.tsx`) | `/dashboard/listings/pending-review` |
    | طلبات إضافة أصناف | `getItemRequests("PENDING")` length (same shape check against `item-requests/page.tsx`) | `/dashboard/item-requests` |
    | مرتجعات جديدة | `getAdminReturns({ status: "REQUESTED", limit: 1 }).total` | `/dashboard/returns` |
    | عربون طلبات بانتظار التأكيد | `getOrderDeposits()` length | `/dashboard/order-deposits` |
    | إيصالات عربون كبائن | `getCabinDeposits("RECEIPT_SUBMITTED")` length (check the shape in `cabin-orders/deposits/page.tsx`) | `/dashboard/cabin-orders/deposits` |
    | تذاكر دعم مفتوحة | `getSupportTickets()` filtered to `status === "OPEN"` | `/dashboard/support` |
    | طلبات خدمة تحتاج إجراء | `getServiceRequestActionCount().count` | `/dashboard/service-requests` |

    Put the count logic in `lib/dashboard/needs-action.ts` as `buildNeedsAction(results: PromiseSettledResult<number>[]): { key; label; href; count }[]` with a unit test in `lib/dashboard/__tests__/needs-action.test.ts`. The test checks that rejected entries are dropped, order is preserved, and a zero count is kept. TDD it like Task 3.
  - **"أحدث الطلبات" `Section`.** Uses `getOrders()`, sorted by `createdAt` descending, first 8, in a `ResponsiveTable` with columns:
    - رقم الطلب: `<bdi dir="ltr">#{id.slice(0, 8)}</bdi>`; mobile title
    - العميل: name; mobile subtitle
    - الحالة: `StatusBadge`
    - الإجمالي: `Money`
    - التاريخ: `DateText relative`

    Rows link to `/dashboard/orders/{id}`. The section action is "عرض كل الطلبات".
  - Loading uses `LoadingState variant="cards"` for KPIs. If `getAdminStats` fails, show `ErrorState onRetry={reload}` in place of the KPI grid, and still render the other sections.

- [ ] **Step 2: Orders list (`app/dashboard/orders/page.tsx`).** Read the current file. Keep the `Order` type, the client-side search (id, customer name, email) and `handleStatusUpdate`, including any inline status change control. Rebuild:
  - `PageHeader` with title "الطلبات" and description "متابعة جميع طلبات الأصناف وتحديث حالاتها".
  - `useAsync(() => apiClient.getOrders(), [])`.
  - `FilterTabs` for status: الكل, PENDING, CONFIRMED, PROCESSING, SHIPPED, DELIVERED, DELIVERY_FAILED, CANCELLED. Labels come from `arabicLabel` and counts are computed from the loaded orders. This replaces the status `Select`.
  - `SearchInput` with placeholder "ابحث برقم الطلب أو اسم العميل أو البريد".
  - A `ResponsiveTable` with the same columns the current table shows (read them from the file), statuses through `StatusBadge`, money through `Money`, and dates through `DateText`. Row click goes to the order detail.
  - Client-side `Pagination` (`page`, `pageSize` with options 10/20/50, total = filtered length) that resets to page 1 when filters change. This replaces the raw `<select>`.
  - States: `LoadingState variant="table"`; `ErrorState onRetry={reload}`; when filtered results are empty, an `EmptyState` with title "لا توجد طلبات مطابقة" and a "مسح الفلاتر" action, or "لا توجد طلبات بعد" when there are no orders at all.
  - Delete `getStatusColor` and any private colour map.
  - If the status update is destructive (e.g. CANCELLED), confirm via `useConfirm` with title "إلغاء الطلب؟" and tone danger.

- [ ] **Step 3: Items list (`app/dashboard/items/page.tsx`).** Leave `ItemsTable`, `BulkActionBar` and `ImportDialog` untouched (they're redesigned in sub-project 3). Change only:
  - The header becomes `PageHeader` with title "الأصناف", description "إدارة كتالوج الأصناف وأسعارها وحالة ظهورها", and its existing action buttons moved into `actions`. The single most important action ("إضافة صنف") becomes `variant="electric"`; the others are `outline`.
  - `confirm(…)` at the delete handler becomes `await confirm({ title: "حذف الصنف؟", description: <existing message>, confirmLabel: "حذف", tone: "danger" })` via `useConfirm()`, rendering its dialog element. Use the hook's actual return shape (see `confirm-dialog.tsx`).
  - The full-page loading spinner becomes `LoadingState variant="table"`. The load failure gets an `ErrorState` with retry calling the existing load function, while keeping the toast.
  - The empty result uses `EmptyState`.
  - Replace any raw palette classes in this page file with tokens.

- [ ] **Step 4: Verify pilots statically**

```bash
npm test && npx tsc --noEmit && npm run lint && npm run build
grep -nE "confirm\(|prompt\(|(slate|gray|blue|green|red|orange|purple)-[0-9]{2,3}|#[0-9a-fA-F]{6}|bg-clip-text" app/dashboard/page.tsx app/dashboard/orders/page.tsx app/dashboard/items/page.tsx || echo clean
```

Expected: tests, tsc, lint and build pass; grep prints `clean`. A `confirm(` hit that is the hook's own function (e.g. `await confirm({`) is allowed; `window.confirm` / bare `confirm("…")` is not.

- [ ] **Step 5: Commit**

```bash
git add app/dashboard/page.tsx app/dashboard/orders/page.tsx app/dashboard/items/page.tsx lib/dashboard
git commit -m "feat(admin): pilot pages on the new kit (overview with needs-action, orders, items)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 10: Browser verification and regression sweep

**Files:** none to create. Fixes go to the files that need them and are committed separately.

- [ ] **Step 1: Run the stack.** The backend runs natively against Docker MySQL (see the local-dev-setup memory); the admin runs with `npm run dev` on :3003. Log in as an admin.

- [ ] **Step 2: Screenshots** of shell + `/dashboard`, `/dashboard/orders` and `/dashboard/items`, each at 1440×900 and 375×812, in light and in dark (12 shots). Save them to the session scratchpad. Check for:
  - no horizontal page scroll (`document.documentElement.scrollWidth <= innerWidth`);
  - tables become cards at 375;
  - the drawer is flush to the right edge;
  - the palette is centred;
  - badges are readable in dark;
  - the browser console has no errors.

- [ ] **Step 3: Keyboard pass.** Tab to the skip link, then Enter, and focus moves to main. Cmd/Ctrl+K opens the palette; arrow keys and Enter navigate; Esc closes. The drawer traps focus and Esc closes it. The user menu opens with Enter.

- [ ] **Step 4: Regression sweep.** Visit every sidebar destination (about 45) plus one detail page each for orders, items, traders and cabin-orders. Each must render without a crash or console error. Un-migrated pages will look partly old; that's expected. Record any page whose content is unreadable in dark mode (e.g. `bg-white` cards) in the hand-off notes for sub-project 2. Fix a page now only when the fix is a one-class token swap.

- [ ] **Step 5: Final checks**

```bash
npm test && npx tsc --noEmit && npm run lint && npm run build
git status --short   # only intended files
```

- [ ] **Step 6: Commit any fixes** with explicit paths. Then hand over to `superpowers:finishing-a-development-branch`; merging and deploying need the owner's go-ahead.
