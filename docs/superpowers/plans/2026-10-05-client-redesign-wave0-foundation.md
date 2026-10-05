# Client Redesign — Wave 0 (Foundation) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Lay the single foundation (tokens, fonts, primitives, nav/IA config, site shell, account hub shell, media pipeline, drift guard) that every Wave 1 page will be built from.

**Architecture:** All design decisions live in `app/globals.css` tokens + `components/ui/*` primitives; all navigation lives in two pure config modules (`lib/navigation/site-nav.ts`, `lib/navigation/account-nav.ts`) consumed by Header, MobileDrawer, Footer and AccountShell; account routes move into an `app/(account)` route group (URLs unchanged). Pure logic is unit-tested with vitest; visual work is verified by `next build` + screenshots.

**Tech Stack:** Next.js 16.3 App Router, React 19, Tailwind 4.1 (CSS-first `@theme`), Radix UI, lucide-react, framer-motion, vitest (node env), OpenAI Images (gpt-image-1) + Videos (Sora 2) REST APIs via fetch, sharp, ffmpeg.

**Spec:** `docs/superpowers/specs/2026-10-05-client-redesign-design.md`

## Global Constraints

- Work in worktree `../elevator-redesign` on branch `feature/redesign-foundation` off `master`. Stage explicit paths only (other sessions share the main worktree). Do not push; merge locally at the end.
- Before writing Next.js code read the relevant guide in `frontend-client/node_modules/next/dist/docs/` (this Next version has breaking changes — see `frontend-client/AGENTS.md`).
- No backend/API/store/business-logic changes; keep every existing component's public props.
- Do NOT edit `lib/i18n/translations.ts`. New strings: `locale === "ar" ? "…" : "…"` inline, or a per-feature strings object in the feature's own file.
- No new runtime dependencies. No AVIF anywhere (next.config deliberately serves WebP only — security).
- Tokens only: no hex/rgb/palette classes in components, radius ≤ `rounded-xl`, shadow ≤ `shadow-lg`, no `dir="rtl"` literal (use `dir` from `useI18n()`), no `text-[Npx]`.
- Logical spacing only (`ms/me/ps/pe/start/end`), directional icons get `rtl:rotate-180`.
- Mobile-first: author classes for 390px, add `sm:/md:/lg:` upward. Tap targets ≥ 44px (`h-11`), form text ≥ 16px.
- Brand values: primary `#0A7BE8` (logo blue), navy `#0B1B33`. Fonts: IBM Plex Sans Arabic + IBM Plex Sans, weights 400/500/600/700.
- Naming: قطع الغيار · مصعد (headings) · عقد صيانة vs طلب خدمة · مشاريعي vs مشاريع نفذناها.
- Commit trailer: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **English locale / LTR**: every new shell piece (header, drawer, footer, AccountShell) must flip correctly when `dir="ltr"` — tested by `site-nav`/`account-nav` tests asserting both `ar` and `en` labels exist, and by the LTR screenshot pass in Task 14.
2. **Logged-out visitor on an account-group route** (`/favorites`, `/rewards` are public): AccountShell must render children without the sidebar, never redirect — pinned by `shouldShowAccountShell` tests in Task 9.
3. **Flow routes inside the account group** (`/projects/new`, `/returns/new/[orderId]`, `/support/new`) must not get the sidebar — pinned in Task 9 tests.
4. **A nav href that points to no route** (typo, moved page) — pinned by the route-existence test in Task 5.
5. **Dark mode on navy surfaces**: `--navy` must stay navy in `.dark` and text on it must use `navy-foreground` — pinned by the token test in Task 1 and dark screenshots in Task 14.

---

## File Structure

```
frontend-client/
  app/globals.css                         MODIFY  tokens, radius fix, type scale, navy, font var
  app/layout.tsx                          MODIFY  IBM Plex fonts
  app/(account)/layout.tsx                CREATE  wraps AccountShell
  app/(account)/account/page.tsx          CREATE  overview
  app/(account)/{orders,cabin-orders,project-orders,projects,returns,service-requests,
                 maintenance,wallet,rewards,favorites,support,profile}/   MOVE (git mv)
  app/help/page.tsx                       CREATE  public help center
  app/design-cabin/review/page.tsx        MODIFY  ~~permanentRedirect('/studio')~~ SUPERSEDED (controller ruling 2026-10-05): /design-cabin/review stays live — it is the Studio's cabin-order submit step; do NOT redirect. See spec §3.
  components/ui/button.tsx                MODIFY  radius
  components/ui/page-header.tsx           MODIFY  type scale + size="detail"
  components/ui/section-header.tsx        MODIFY  type scale, drop tracking
  components/ui/page-hero.tsx             CREATE
  components/ui/section.tsx               CREATE
  components/ui/media-card.tsx            CREATE
  components/ui/trust-row.tsx             CREATE
  components/ui/sticky-action-bar.tsx     CREATE
  components/ui/bottom-sheet.tsx          CREATE
  components/ui/table.tsx                 CREATE
  components/ui/card-grid-skeleton.tsx    CREATE
  components/ui/status-badge.tsx          CREATE
  components/brand/MontraLogo.tsx         MODIFY  token fills
  components/layout/Header.tsx            MODIFY  consumes site-nav
  components/layout/UtilityBar.tsx        MODIFY  consumes site-nav
  components/layout/MobileDrawer.tsx      MODIFY  consumes site-nav
  components/layout/Footer.tsx            MODIFY  consumes site-nav
  components/account/AccountShell.tsx     CREATE
  lib/status.ts (+ .test.ts)              CREATE  status → tone
  lib/navigation/site-nav.ts (+ .test.ts) CREATE  header/drawer/footer config
  lib/navigation/account-nav.ts (+ .test.ts) CREATE account sidebar/tabs config
  lib/account/summary.ts (+ .test.ts)     CREATE  overview counts
  lib/design-lint/rules.ts (+ rules.test.ts, guard.test.ts, baseline.json) CREATE
  lib/media.ts (+ .test.ts)               CREATE  the only place media paths live
  lib/design-tokens.test.ts               CREATE  token sanity
  public/media/*                          CREATE  generated stills + video
  MONTRA_DESIGN_SYSTEM.md                 REWRITE
scripts/media/generate.ts                 CREATE  (repo root, OpenAI REST via fetch)
scripts/media/brief.ts                    CREATE  art-direction prompts
MONTRA_REDESIGN_CONTRACT.md               MODIFY  replace body with pointer to new doc
```

---

### Task 0: Worktree

- [ ] **Step 1: Create worktree and install**

```bash
cd /Users/mahmoodmakhloof/Projects/elevator-ecommerce
git worktree add ../elevator-redesign -b feature/redesign-foundation master
cd ../elevator-redesign/frontend-client && npm install --legacy-peer-deps
npm test 2>&1 | tail -5
```
Expected: existing vitest suite passes (record the count as the baseline).

---

### Task 1: Tokens — brand blue, navy, radius fix, type scale

**Files:**
- Modify: `frontend-client/app/globals.css`
- Test: `frontend-client/lib/design-tokens.test.ts`

**Interfaces:**
- Produces utilities: `bg-navy text-navy-foreground`, `text-display text-h1 text-h2 text-h3 text-body text-small text-caption`, working `rounded` (10px). `bg-ink`/`text-ink-foreground` become aliases of navy.

- [ ] **Step 1: Write the failing test**

```ts
// lib/design-tokens.test.ts
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, it, expect } from 'vitest'

const css = readFileSync(path.resolve(__dirname, '../app/globals.css'), 'utf8')
const block = (sel: string) => {
  const i = css.indexOf(`${sel} {`)
  return css.slice(i, css.indexOf('\n}', i))
}

describe('design tokens', () => {
  it('primary is the logo blue #0A7BE8 (hsl 209 92% 47%)', () => {
    expect(block(':root')).toMatch(/--primary:\s*209 92% 47%;/)
  })
  it('navy exists and stays navy in dark mode', () => {
    expect(block(':root')).toMatch(/--navy:\s*215 65% 12%;/)
    expect(block('.dark')).toMatch(/--navy:\s*215 65% 1[0-2]%;/)
  })
  it('ink is an alias of navy (no more near-white ink)', () => {
    expect(block(':root')).toMatch(/--ink:\s*var\(--navy\);/)
  })
  it('no dead v3 radius key; default radius wired through --radius-base', () => {
    expect(css).not.toContain('--radius-DEFAULT')
    expect(css).toMatch(/--radius:\s*var\(--radius-base\);/)
  })
  it('defines the type scale utilities', () => {
    for (const u of ['display', 'h1', 'h2', 'h3', 'body', 'small', 'caption'])
      expect(css).toContain(`@utility text-${u} {`)
  })
  it('uses IBM Plex font variables', () => {
    expect(css).toMatch(/--font-sans:\s*var\(--font-plex-arabic\), var\(--font-plex-sans\)/)
  })
})
```

- [ ] **Step 2: Run to verify it fails**

Run: `cd frontend-client && npx vitest run lib/design-tokens.test.ts`
Expected: FAIL (primary is `224 62% 40%`, no `--navy`).

- [ ] **Step 3: Edit `app/globals.css`**

In `:root` replace the Brand Primary + Ink blocks and the radius line:

```css
  /* Brand Primary — the logo blue (#0A7BE8). One blue across logo, links, buttons. */
  --primary: 209 92% 47%;
  --primary-hover: 211 88% 39%;    /* #0C63BA */
  --primary-foreground: 0 0% 100%;

  /* Navy — hero bands, footer, feature panels. Navy in BOTH themes. (#0B1B33) */
  --navy: 215 65% 12%;
  --navy-foreground: 210 30% 96%;
  /* Deprecated alias: "ink" used to be near-white in light mode. */
  --ink: var(--navy);
  --ink-foreground: var(--navy-foreground);
```
Change `--accent` to a tint of the new blue: `--accent: 209 90% 95%;` and `--accent-foreground: 211 88% 33%;`.
Rename the geometry line `--radius: 0.625rem;` → `--radius-base: 0.625rem;`.

In `.dark` replace `--ink`/`--ink-foreground` lines with:
```css
  --navy: 215 65% 11%;
  --navy-foreground: 210 30% 96%;
  --ink: var(--navy);
  --ink-foreground: var(--navy-foreground);
  --primary: 209 95% 64%;          /* #4FA8FF — logo dark-mode blue */
  --primary-hover: 209 95% 72%;
```
(delete the old dark `--primary`/`--primary-hover` lines.)

In `@theme inline` add after the scrim lines:
```css
  --color-navy: hsl(var(--navy));
  --color-navy-foreground: hsl(var(--navy-foreground));
```
`--color-ink` / `--color-ink-foreground` keep working through the alias. Replace `--radius-DEFAULT: var(--radius);` with `--radius: var(--radius-base);`. Replace the `--font-sans` line with:
```css
  --font-sans: var(--font-plex-arabic), var(--font-plex-sans), system-ui, -apple-system, "Segoe UI", sans-serif;
```

Append after the `@theme inline` block:
```css
/* Type scale — fixed on phones, grows to desktop via clamp(). */
@utility text-display { font-size: clamp(2.125rem, 1.4rem + 3.2vw, 3.5rem); line-height: 1.15; font-weight: 700; }
@utility text-h1 { font-size: clamp(1.75rem, 1.3rem + 2vw, 2.75rem); line-height: 1.2; font-weight: 700; }
@utility text-h2 { font-size: clamp(1.375rem, 1.1rem + 1.2vw, 2rem); line-height: 1.25; font-weight: 600; }
@utility text-h3 { font-size: clamp(1.125rem, 1rem + 0.5vw, 1.375rem); line-height: 1.35; font-weight: 600; }
@utility text-body { font-size: 1rem; line-height: 1.7; }
@utility text-small { font-size: 0.875rem; line-height: 1.6; }
@utility text-caption { font-size: 0.75rem; line-height: 1.5; }

/* Arabic script must never be letter-spaced. */
:lang(ar) h1, :lang(ar) h2, :lang(ar) h3, :lang(ar) h4,
:lang(ar) .tracking-tight, :lang(ar) .tracking-wide, :lang(ar) .tracking-wider { letter-spacing: 0; }
```
Then `grep -n "var(--radius)" app/globals.css components -r` and change every hit to `var(--radius-base)`. Also update `.blueprint-grid` (search the file) so its lines are `hsl(var(--navy-foreground) / 0.06)`.

- [ ] **Step 4: Run test + compiled-CSS check**

```bash
npx vitest run lib/design-tokens.test.ts
npx next build 2>&1 | tail -3
grep -oh '\.rounded{[^}]*}' .next/static/css/*.css | head -1
```
Expected: PASS; build OK; `.rounded{border-radius:var(--radius-base)}` (10px), NOT `.25rem`.

- [ ] **Step 5: Commit**

```bash
git add frontend-client/app/globals.css frontend-client/lib/design-tokens.test.ts
git commit -m "feat(design): logo-blue primary, navy token, working radius, type scale"
```

---

### Task 2: Fonts + logo on tokens

**Files:**
- Modify: `frontend-client/app/layout.tsx:3,24-28,137`
- Modify: `frontend-client/components/brand/MontraLogo.tsx:46,50`

- [ ] **Step 1: Swap fonts in `app/layout.tsx`**

```tsx
import { IBM_Plex_Sans, IBM_Plex_Sans_Arabic } from "next/font/google";

const plexArabic = IBM_Plex_Sans_Arabic({
  subsets: ["arabic"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-plex-arabic",
  display: "swap",
});
const plexSans = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-plex-sans",
  display: "swap",
});
```
Remove the `Inter`/`Tajawal` import and consts. Body: `className={`${plexArabic.variable} ${plexSans.variable} font-sans`}`.
Also change `TITLE_AR` to `"مونترا — تركيب وصيانة المصاعد والكبائن وقطع الغيار في مصر"` and `DESCRIPTION_AR` to `"مونترا شركة مصاعد متكاملة: تركيب مصاعد جديدة، عقود صيانة، تصميم كبائن، وقطع غيار أصلية بضمان مكتوب وتوصيل لكل المحافظات."`

- [ ] **Step 2: Logo fills on tokens** — in `MontraLogo.tsx` replace
`"fill-[#0A7BE8] dark:fill-[#4FA8FF]"` → `"fill-primary"` and
`"fill-[#0A3F8F] dark:fill-[#1F74DB]"` → `"fill-primary-hover"`.

- [ ] **Step 3: Verify**

```bash
cd frontend-client && npx tsc --noEmit && npx vitest run && npx next build 2>&1 | tail -3
grep -l "IBM Plex Sans Arabic" .next/static/css/*.css | head -1
```
Expected: all green; a CSS file references IBM Plex Sans Arabic.

- [ ] **Step 4: Commit**

```bash
git add frontend-client/app/layout.tsx frontend-client/components/brand/MontraLogo.tsx
git commit -m "feat(design): IBM Plex Sans Arabic + full-company metadata; logo on tokens"
```

---

### Task 3: Design drift guard

**Files:**
- Create: `frontend-client/lib/design-lint/rules.ts`, `rules.test.ts`, `guard.test.ts`, `baseline.json`
- Modify: `frontend-client/vitest.config.ts` (no change needed — `lib/**/*.test.ts` already included)

**Interfaces:**
- Produces: `findViolations(source: string): Violation[]`, `type Violation = { rule: RuleId; match: string }`, `type RuleId = 'hex' | 'palette' | 'radius' | 'shadow' | 'dir' | 'textpx'`.

- [ ] **Step 1: Failing rule tests**

```ts
// lib/design-lint/rules.test.ts
import { describe, it, expect } from 'vitest'
import { findViolations } from './rules'

const rules = (s: string) => findViolations(s).map((v) => v.rule)

describe('findViolations', () => {
  it('flags arbitrary hex colors', () => {
    expect(rules('className="bg-[#0B1226]"')).toEqual(['hex'])
    expect(rules('fill="#0A7BE8"')).toEqual(['hex'])
  })
  it('ignores hash links and ids', () => {
    expect(rules('href="#faq"')).toEqual([])
  })
  it('flags Tailwind palette colors but not tokens', () => {
    expect(rules('text-slate-500 bg-blue-600')).toEqual(['palette', 'palette'])
    expect(rules('bg-primary text-muted-foreground bg-success-soft')).toEqual([])
  })
  it('flags big radius and heavy shadow', () => {
    expect(rules('rounded-2xl rounded-t-3xl shadow-2xl shadow-xl')).toEqual(['radius', 'radius', 'shadow', 'shadow'])
    expect(rules('rounded-xl shadow-lg')).toEqual([])
  })
  it('flags hardcoded rtl and px text sizes', () => {
    expect(rules('<div dir="rtl">')).toEqual(['dir'])
    expect(rules('text-[11px]')).toEqual(['textpx'])
    expect(rules('text-[var(--x)]')).toEqual([])
  })
})
```

- [ ] **Step 2: Run** `npx vitest run lib/design-lint/rules.test.ts` → FAIL (module missing).

- [ ] **Step 3: Implement `rules.ts`**

```ts
export type RuleId = 'hex' | 'palette' | 'radius' | 'shadow' | 'dir' | 'textpx'
export type Violation = { rule: RuleId; match: string }

const PALETTE =
  'slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose'

const RULES: [RuleId, RegExp][] = [
  ['hex', /\[#[0-9a-fA-F]{3,8}\]|(?:fill|stroke|color|stopColor)=["']#[0-9a-fA-F]{3,8}["']|["'`]#[0-9a-fA-F]{6}["'`]/g],
  ['palette', new RegExp(`\\b(?:bg|text|border|from|to|via|ring|fill|stroke|outline|divide|decoration|placeholder)-(?:${PALETTE})-\\d{2,3}\\b`, 'g')],
  ['radius', /\brounded(?:-[a-z]{1,2})?-(?:2xl|3xl|4xl)\b/g],
  ['shadow', /\bshadow-(?:xl|2xl)\b/g],
  ['dir', /\bdir=["']rtl["']/g],
  ['textpx', /\btext-\[\d+(?:\.\d+)?px\]/g],
]

export function findViolations(source: string): Violation[] {
  const out: { rule: RuleId; match: string; index: number }[] = []
  for (const [rule, re] of RULES) {
    for (const m of source.matchAll(re)) out.push({ rule, match: m[0], index: m.index ?? 0 })
  }
  return out.sort((a, b) => a.index - b.index).map(({ rule, match }) => ({ rule, match }))
}
```

- [ ] **Step 4: Guard test (ratchet against a baseline)**

```ts
// lib/design-lint/guard.test.ts
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { describe, it, expect } from 'vitest'
import { findViolations } from './rules'

const ROOT = path.resolve(__dirname, '../..')
const BASELINE = path.join(__dirname, 'baseline.json')
// Legitimate exceptions: 3D material data, print sheets, the <html dir> root.
const ALLOW = [/^components\/cabin\//, /^lib\/cabin\//, /^components\/studio\/SpecSheet/, /^components\/projects\/PrintProjectTemplate/, /^app\/studio\/print\//, /^app\/layout\.tsx$/, /^lib\/design-lint\//]

function scan(): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const dir of ['app', 'components']) {
    for (const rel of readdirSync(path.join(ROOT, dir), { recursive: true }) as string[]) {
      const file = `${dir}/${rel}`.replaceAll('\\', '/')
      if (!/\.(tsx|ts)$/.test(file) || /\.test\.tsx?$/.test(file) || ALLOW.some((r) => r.test(file))) continue
      const n = findViolations(readFileSync(path.join(ROOT, file), 'utf8')).length
      if (n) counts[file] = n
    }
  }
  return counts
}

describe('design drift guard', () => {
  it('no file gains design-token violations (ratchet)', () => {
    const now = scan()
    if (process.env.UPDATE_DESIGN_BASELINE) writeFileSync(BASELINE, JSON.stringify(now, null, 2) + '\n')
    const base: Record<string, number> = JSON.parse(readFileSync(BASELINE, 'utf8'))
    const worse = Object.entries(now).filter(([f, n]) => n > (base[f] ?? 0)).map(([f, n]) => `${f}: ${base[f] ?? 0} → ${n}`)
    expect(worse, `New design violations (use tokens; see MONTRA_DESIGN_SYSTEM.md):\n${worse.join('\n')}`).toEqual([])
  })
})
```

- [ ] **Step 5: Generate baseline, run all**

```bash
echo '{}' > lib/design-lint/baseline.json
UPDATE_DESIGN_BASELINE=1 npx vitest run lib/design-lint
npx vitest run lib/design-lint
```
Expected: PASS. `baseline.json` lists current offenders. **Only ever lower it** (re-run with `UPDATE_DESIGN_BASELINE=1` after fixing files; review the diff shows only decreases).

- [ ] **Step 6: Commit**

```bash
git add frontend-client/lib/design-lint
git commit -m "feat(design): drift guard — ratchet on hex/palette/radius/shadow/dir/px-text"
```

---

### Task 4: Status tones + StatusBadge, fixed primitives

**Files:**
- Create: `frontend-client/lib/status.ts`, `lib/status.test.ts`, `components/ui/status-badge.tsx`
- Modify: `components/ui/button.tsx:10,30`, `components/ui/page-header.tsx`, `components/ui/section-header.tsx`

**Interfaces:**
- Produces: `statusTone(status: string | null | undefined): StatusTone`, `type StatusTone = 'success' | 'warning' | 'info' | 'destructive'`; `<StatusBadge status={string} label?={ReactNode} className? />`; `PageHeader` gains `size?: 'page' | 'detail'` (default `'page'`).

- [ ] **Step 1: Failing test**

```ts
// lib/status.test.ts
import { describe, it, expect } from 'vitest'
import { statusTone } from './status'

describe('statusTone', () => {
  it.each([
    ['DELIVERED', 'success'], ['completed', 'success'], ['PAID', 'success'], ['APPROVED', 'success'], ['ACTIVE', 'success'], ['RESOLVED', 'success'],
    ['PENDING', 'warning'], ['SHIPPED', 'warning'], ['IN_PROGRESS', 'warning'], ['RECEIPT_SUBMITTED', 'warning'], ['UNDER_REVIEW', 'warning'], ['PAUSED', 'warning'],
    ['CANCELLED', 'destructive'], ['REJECTED', 'destructive'], ['DELIVERY_FAILED', 'destructive'], ['DECLINED', 'destructive'], ['EXPIRED', 'destructive'],
    ['QUOTED', 'info'], ['REQUESTED', 'info'], ['SOMETHING_NEW', 'info'], [undefined, 'info'],
  ])('%s → %s', (s, tone) => expect(statusTone(s as string | undefined)).toBe(tone))
})
```

- [ ] **Step 2:** `npx vitest run lib/status.test.ts` → FAIL.

- [ ] **Step 3: Implement**

```ts
// lib/status.ts — the ONE status → colour mapping (spec §6; replaces 11 local maps in Wave 1).
export type StatusTone = 'success' | 'warning' | 'info' | 'destructive'

const SUCCESS = new Set(['DELIVERED', 'COMPLETED', 'PAID', 'APPROVED', 'PARTIALLY_APPROVED', 'PARTIALLY_COMPLETED', 'ACTIVE', 'RESOLVED', 'ACCEPTED', 'DONE', 'CONFIRMED_PAID'])
const WARNING = new Set(['PENDING', 'PENDING_PAYMENT', 'PROCESSING', 'CONFIRMED', 'SHIPPED', 'ASSIGNED', 'IN_PROGRESS', 'SCHEDULED', 'INSPECTED', 'RECEIPT_SUBMITTED', 'UNDER_REVIEW', 'PAUSED', 'OPEN', 'UNPAID'])
const DESTRUCTIVE = new Set(['CANCELLED', 'REJECTED', 'PARTIALLY_REJECTED', 'FAILED', 'DELIVERY_FAILED', 'DECLINED', 'EXPIRED', 'MISSED', 'VOID'])

export function statusTone(status: string | null | undefined): StatusTone {
  const s = (status ?? '').toUpperCase()
  if (SUCCESS.has(s)) return 'success'
  if (WARNING.has(s)) return 'warning'
  if (DESTRUCTIVE.has(s)) return 'destructive'
  return 'info'
}
```

```tsx
// components/ui/status-badge.tsx
"use client";
import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { statusTone } from "@/lib/status";

export interface StatusBadgeProps { status: string | null | undefined; label?: React.ReactNode; className?: string }

/** A status pill whose colour always comes from lib/status — never pick a variant by hand. */
export function StatusBadge({ status, label, className }: StatusBadgeProps) {
  return <Badge variant={statusTone(status)} className={className}>{label ?? status}</Badge>;
}
```

- [ ] **Step 4: Fix primitives**
  - `button.tsx`: base class `rounded` stays (now 10px via Task 1); `sm` size: `"h-9 rounded px-3 text-sm"`; add size `touch: "h-11 px-5 text-base"` (mobile sticky bars). Keep every existing variant/size.
  - `page-header.tsx`: add `size?: "page" | "detail"`; h1 class `size === "detail" ? "text-h2 text-foreground" : "text-h1 text-foreground"`; description class `text-body text-muted-foreground max-w-2xl`; container `mb-6 border-b border-border pb-5 md:mb-8 md:pb-6`.
  - `section-header.tsx`: h2 → `"text-h2 text-foreground"`; description → `"max-w-2xl text-body text-muted-foreground"`; eyebrow Badge drop `uppercase tracking-wide`.

- [ ] **Step 5: Verify + commit**

```bash
npx vitest run && npx tsc --noEmit
git add frontend-client/lib/status.ts frontend-client/lib/status.test.ts frontend-client/components/ui/status-badge.tsx frontend-client/components/ui/button.tsx frontend-client/components/ui/page-header.tsx frontend-client/components/ui/section-header.tsx
git commit -m "feat(ui): single status→tone map, StatusBadge, type-scale headers, touch button"
```

---

### Task 5: Site navigation config (single source for header, drawer, footer)

**Files:**
- Create: `frontend-client/lib/navigation/site-nav.ts`, `lib/navigation/site-nav.test.ts`

**Interfaces:**
- Produces:
```ts
type L = { ar: string; en: string }
type NavLink = { href: string; label: L; description?: L; icon: IconKey }
type NavGroup = { id: 'parts' | 'install' | 'maintenance' | 'studio' | 'business' | 'knowledge'; label: L; href: string; links: NavLink[] }
type IconKey = 'parts' | 'install' | 'maintenance' | 'cabin' | 'project' | 'calculator' | 'gallery' | 'guide' | 'blog' | 'brand' | 'price' | 'howto' | 'help' | 'about' | 'warranty' | 'rewards' | 'terms' | 'privacy'
export const PRIMARY_CTA: { href: '/services/book'; label: L }
export const MAIN_NAV: NavGroup[]          // 6 groups, spec §3 order
export const INTENT_TILES: NavLink[]       // 5 drawer tiles: parts, install, maintenance, cabin, project
export const UTILITY_LINKS: NavLink[]      // help, about
export const FOOTER_COLUMNS: { title: L; links: NavLink[] }[]  // 4 columns
export const FOOTER_TAGLINE: L
export const pick: (l: L, locale: string) => string
```

- [ ] **Step 1: Failing test**

```ts
// lib/navigation/site-nav.test.ts
import { existsSync } from 'node:fs'
import path from 'node:path'
import { describe, it, expect } from 'vitest'
import { MAIN_NAV, INTENT_TILES, UTILITY_LINKS, FOOTER_COLUMNS, PRIMARY_CTA } from './site-nav'

const APP = path.resolve(__dirname, '../../app')
/** True when some page.tsx under app/ (route groups ignored) serves this pathname. */
function routeExists(href: string): boolean {
  const p = href.split(/[?#]/)[0].replace(/^\//, '')
  const candidates = [p, `(account)/${p}`].map((r) => path.join(APP, r, 'page.tsx'))
  return candidates.some(existsSync)
}
const all = [...MAIN_NAV.flatMap((g) => [{ href: g.href, label: g.label }, ...g.links]), ...INTENT_TILES, ...UTILITY_LINKS, ...FOOTER_COLUMNS.flatMap((c) => c.links), PRIMARY_CTA]

describe('site navigation', () => {
  it('has the six intent groups in order', () => {
    expect(MAIN_NAV.map((g) => g.id)).toEqual(['parts', 'install', 'maintenance', 'studio', 'business', 'knowledge'])
  })
  it('every link points at a real route', () => {
    const missing = all.filter((l) => !routeExists(l.href)).map((l) => l.href)
    expect(missing).toEqual([])
  })
  it('every label is bilingual', () => {
    for (const l of all) { expect(l.label.ar.trim()).not.toBe(''); expect(l.label.en.trim()).not.toBe('') }
  })
  it('Cabin Studio appears once in the main nav', () => {
    const hrefs = MAIN_NAV.flatMap((g) => [g.href, ...g.links.map((l) => l.href)])
    expect(hrefs.filter((h) => h === '/studio')).toHaveLength(1)
  })
  it('rewards is not in the main nav; uses canonical naming', () => {
    expect(MAIN_NAV.flatMap((g) => g.links).some((l) => l.href === '/rewards')).toBe(false)
    expect(MAIN_NAV[0].label.ar).toBe('قطع الغيار')
    expect(JSON.stringify(MAIN_NAV)).not.toContain('المنتجات')
  })
  it('footer has four columns', () => expect(FOOTER_COLUMNS).toHaveLength(4))
})
```

Note: `/help` does not exist until Task 10 — the route test will fail on it until then; that is expected. Implement Task 10 before declaring Task 5 green, OR temporarily run with `-t 'every label'` and come back. Recommended order: do Task 10 right after this task.

- [ ] **Step 2:** `npx vitest run lib/navigation/site-nav.test.ts` → FAIL (module missing).

- [ ] **Step 3: Implement `site-nav.ts`**

```ts
// lib/navigation/site-nav.ts — the ONLY place the storefront's navigation is defined (spec §3).
export type L = { ar: string; en: string }
export type IconKey = 'parts' | 'install' | 'maintenance' | 'cabin' | 'project' | 'calculator' | 'gallery' | 'guide' | 'blog' | 'brand' | 'price' | 'howto' | 'help' | 'about' | 'warranty' | 'rewards' | 'terms' | 'privacy'
export type NavLink = { href: string; label: L; description?: L; icon: IconKey }
export type NavGroup = { id: 'parts' | 'install' | 'maintenance' | 'studio' | 'business' | 'knowledge'; label: L; href: string; links: NavLink[] }

export const pick = (l: L, locale: string) => (locale === 'ar' ? l.ar : l.en)

export const PRIMARY_CTA = { href: '/services/book' as const, label: { ar: 'احجز معاينة', en: 'Book an inspection' } }

export const MAIN_NAV: NavGroup[] = [
  { id: 'parts', label: { ar: 'قطع الغيار', en: 'Spare parts' }, href: '/categories', links: [
    { href: '/categories', icon: 'parts', label: { ar: 'كل الفئات', en: 'All categories' } },
    { href: '/brands', icon: 'brand', label: { ar: 'الماركات', en: 'Brands' } },
    { href: '/prices', icon: 'price', label: { ar: 'أسعار قطع الغيار', en: 'Spare-part prices' } },
  ] },
  { id: 'install', label: { ar: 'تركيب مصعد', en: 'New elevator' }, href: '/services/installation', links: [
    { href: '/services/installation', icon: 'install', label: { ar: 'تركيب مصعد جديد', en: 'New elevator installation' }, description: { ar: 'من المعاينة للتشغيل بضمان مكتوب', en: 'Survey to handover, written warranty' } },
    { href: '/elevator-price-calculator', icon: 'calculator', label: { ar: 'حاسبة سعر المصعد', en: 'Elevator price calculator' }, description: { ar: 'اعرف التكلفة في دقيقة', en: 'Know the cost in a minute' } },
    { href: '/projects-gallery', icon: 'gallery', label: { ar: 'مشاريع نفذناها', en: 'Completed projects' } },
  ] },
  { id: 'maintenance', label: { ar: 'الصيانة', en: 'Maintenance' }, href: '/services/maintenance', links: [
    { href: '/services/book?type=REPAIR', icon: 'maintenance', label: { ar: 'إصلاح عطل الآن', en: 'Fix a breakdown now' }, description: { ar: 'فني يوصلك بسرعة', en: 'A technician comes to you' } },
    { href: '/services/maintenance', icon: 'maintenance', label: { ar: 'عقود الصيانة الشهرية', en: 'Monthly maintenance contracts' } },
    { href: '/guides', icon: 'guide', label: { ar: 'أدلة الصيانة', en: 'Maintenance guides' } },
  ] },
  { id: 'studio', label: { ar: 'استوديو الكبائن', en: 'Cabin Studio' }, href: '/studio', links: [] },
  { id: 'business', label: { ar: 'للشركات والمقاولين', en: 'For contractors' }, href: '/projects/new', links: [
    { href: '/projects/new', icon: 'project', label: { ar: 'طلب عرض سعر لمشروع', en: 'Request a project quote' }, description: { ar: 'ارفع قائمة المواد واستلم عرض واحد', en: 'Upload your BOM, get one quote' } },
    { href: '/how-it-works', icon: 'howto', label: { ar: 'كيف يعمل مونترا', en: 'How Montra works' } },
  ] },
  { id: 'knowledge', label: { ar: 'المعرفة', en: 'Knowledge' }, href: '/guides', links: [
    { href: '/guides', icon: 'guide', label: { ar: 'الأدلة', en: 'Guides' } },
    { href: '/blog', icon: 'blog', label: { ar: 'المدونة', en: 'Blog' } },
  ] },
]

export const INTENT_TILES: NavLink[] = [
  { href: '/categories', icon: 'parts', label: { ar: 'قطع غيار', en: 'Spare parts' } },
  { href: '/services/installation', icon: 'install', label: { ar: 'تركيب مصعد', en: 'New elevator' } },
  { href: '/services/maintenance', icon: 'maintenance', label: { ar: 'صيانة وإصلاح', en: 'Maintenance' } },
  { href: '/studio', icon: 'cabin', label: { ar: 'تصميم كابينة', en: 'Design a cabin' } },
  { href: '/projects/new', icon: 'project', label: { ar: 'عرض سعر مشروع', en: 'Project quote' } },
]

export const UTILITY_LINKS: NavLink[] = [
  { href: '/help', icon: 'help', label: { ar: 'مركز المساعدة', en: 'Help center' } },
  { href: '/about', icon: 'about', label: { ar: 'من نحن', en: 'About us' } },
]

export const FOOTER_TAGLINE: L = {
  ar: 'مونترا — كل ما يحتاجه مصعدك، من التركيب للصيانة لقطع الغيار.',
  en: 'Montra — everything your elevator needs, from installation to maintenance to spare parts.',
}

export const FOOTER_COLUMNS: { title: L; links: NavLink[] }[] = [
  { title: { ar: 'الخدمات', en: 'Services' }, links: [
    { href: '/services', icon: 'install', label: { ar: 'كل الخدمات', en: 'All services' } },
    { href: '/services/installation', icon: 'install', label: { ar: 'تركيب مصعد جديد', en: 'New installation' } },
    { href: '/services/maintenance', icon: 'maintenance', label: { ar: 'عقود الصيانة', en: 'Maintenance contracts' } },
    { href: '/studio', icon: 'cabin', label: { ar: 'استوديو الكبائن', en: 'Cabin Studio' } },
    { href: '/elevator-price-calculator', icon: 'calculator', label: { ar: 'حاسبة سعر المصعد', en: 'Price calculator' } },
    { href: '/projects/new', icon: 'project', label: { ar: 'عرض سعر لمشروع', en: 'Project quote' } },
  ] },
  { title: { ar: 'قطع الغيار', en: 'Spare parts' }, links: [
    { href: '/categories', icon: 'parts', label: { ar: 'كل الفئات', en: 'All categories' } },
    { href: '/items', icon: 'parts', label: { ar: 'كل القطع', en: 'All parts' } },
    { href: '/brands', icon: 'brand', label: { ar: 'الماركات', en: 'Brands' } },
    { href: '/prices', icon: 'price', label: { ar: 'أسعار قطع الغيار', en: 'Part prices' } },
  ] },
  { title: { ar: 'الشركة', en: 'Company' }, links: [
    { href: '/about', icon: 'about', label: { ar: 'من نحن', en: 'About us' } },
    { href: '/how-it-works', icon: 'howto', label: { ar: 'كيف يعمل مونترا', en: 'How it works' } },
    { href: '/projects-gallery', icon: 'gallery', label: { ar: 'مشاريع نفذناها', en: 'Completed projects' } },
    { href: '/guides', icon: 'guide', label: { ar: 'الأدلة', en: 'Guides' } },
    { href: '/blog', icon: 'blog', label: { ar: 'المدونة', en: 'Blog' } },
  ] },
  { title: { ar: 'المساعدة والسياسات', en: 'Help & policies' }, links: [
    { href: '/help', icon: 'help', label: { ar: 'مركز المساعدة', en: 'Help center' } },
    { href: '/warranty', icon: 'warranty', label: { ar: 'ضمان مونترا', en: 'Montra warranty' } },
    { href: '/rewards', icon: 'rewards', label: { ar: 'المكافآت', en: 'Rewards' } },
    { href: '/terms', icon: 'terms', label: { ar: 'شروط الاستخدام', en: 'Terms of use' } },
    { href: '/privacy', icon: 'privacy', label: { ar: 'سياسة الخصوصية', en: 'Privacy policy' } },
  ] },
]
```
Projects gallery link: Footer must keep the existing `showProjectsGallery` behaviour (filter `/projects-gallery` out when false) — do that in the Footer component, not here.

- [ ] **Step 4:** Run after Task 10 exists → PASS. **Step 5: Commit** `git add frontend-client/lib/navigation/site-nav.ts frontend-client/lib/navigation/site-nav.test.ts && git commit -m "feat(nav): single intent-based site navigation config"`

---

### Task 6: Layout primitives — PageHero, Section, MediaCard, TrustRow

**Files:** Create `components/ui/page-hero.tsx`, `section.tsx`, `media-card.tsx`, `trust-row.tsx`

**Interfaces:**
- `PageHero({ variant: 'video'|'photo'|'navy'|'compact', eyebrow?, title, description?, actions?, image?: {src,alt}, video?: {poster:string; sources:{src:string;type:string;media?:string}[]}, children?, className? })` — renders `<h1 class="text-display">` for video/photo/navy, `text-h1` for compact.
- `Section({ tone?: 'default'|'surface'|'navy', id?, className?, children })` → `<section class="py-14 md:py-24 …"><div class="container px-4 sm:px-6 lg:px-8">`.
- `MediaCard({ href, image:{src,alt}, title, description?, meta?, className? })` — photo tile, 4:3 image, title over a navy gradient.
- `TrustRow({ items: {icon: LucideIcon; label: ReactNode}[]; tone?: 'onNavy'|'default' })`.

- [ ] **Step 1: Read** `node_modules/next/dist/docs/` guide for `next/image` (`priority`/`preload` prop naming may differ in this version) before writing.

- [ ] **Step 2: Implement `page-hero.tsx`**

```tsx
"use client";
import * as React from "react";
import Image from "next/image";
import { Pause, Play } from "lucide-react";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";

type Media = { src: string; alt: string };
type VideoSource = { src: string; type: string; media?: string };

export interface PageHeroProps {
  variant: "video" | "photo" | "navy" | "compact";
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  image?: Media;
  video?: { poster: string; sources: VideoSource[] };
  children?: React.ReactNode;
  className?: string;
}

/** Plays only when the visitor can afford it: no reduced-motion, no data saver. */
function useCanPlayVideo() {
  const [ok, setOk] = React.useState(false);
  React.useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    if (reduced || saveData) return;
    const w = window as Window & { requestIdleCallback?: (cb: () => void) => number };
    const start = () => setOk(true);
    if (w.requestIdleCallback) w.requestIdleCallback(start); else setTimeout(start, 800);
  }, []);
  return ok;
}

export function PageHero({ variant, eyebrow, title, description, actions, image, video, children, className }: PageHeroProps) {
  const { locale } = useI18n();
  const canPlay = useCanPlayVideo();
  const [ready, setReady] = React.useState(false);
  const [paused, setPaused] = React.useState(false);
  const ref = React.useRef<HTMLVideoElement>(null);
  const media = variant === "video" || variant === "photo";
  const poster = variant === "video" ? video?.poster : image?.src;

  if (variant === "compact") {
    return (
      <header className={cn("border-b border-border bg-surface", className)}>
        <div className="container px-4 py-8 sm:px-6 md:py-12 lg:px-8">
          {eyebrow ? <p className="mb-2 text-small font-medium text-primary">{eyebrow}</p> : null}
          <h1 className="text-h1 text-foreground">{title}</h1>
          {description ? <p className="mt-3 max-w-2xl text-body text-muted-foreground">{description}</p> : null}
          {actions ? <div className="mt-6 flex flex-wrap gap-3">{actions}</div> : null}
        </div>
      </header>
    );
  }

  return (
    <header className={cn("relative isolate overflow-hidden bg-navy text-navy-foreground", media && "min-h-[85svh] md:min-h-[640px]", className)}>
      {media && poster ? (
        <Image src={poster} alt={variant === "photo" ? image?.alt ?? "" : ""} fill priority sizes="100vw" className="-z-20 object-cover" />
      ) : null}
      {variant === "video" && video && canPlay ? (
        <video
          ref={ref}
          className={cn("absolute inset-0 -z-10 h-full w-full object-cover transition-opacity duration-700", ready ? "opacity-100" : "opacity-0")}
          autoPlay muted loop playsInline preload="none" poster={video.poster} aria-hidden="true"
          onCanPlay={() => setReady(true)}
        >
          {video.sources.map((s) => <source key={s.src} src={s.src} type={s.type} media={s.media} />)}
        </video>
      ) : null}
      {/* Navy gradient keeps text legible over any frame. */}
      {media ? <div className="absolute inset-0 -z-10 bg-gradient-to-t from-navy via-navy/70 to-navy/20 md:bg-gradient-to-l md:rtl:bg-gradient-to-r md:from-navy/95 md:via-navy/60 md:to-transparent" /> : <div className="blueprint-grid absolute inset-0 -z-10" />}
      <div className={cn("container flex px-4 sm:px-6 lg:px-8", media ? "min-h-[85svh] items-end pb-10 pt-24 md:min-h-[640px] md:items-center md:pb-16" : "py-14 md:py-24")}>
        <div className="max-w-2xl">
          {eyebrow ? <p className="mb-3 text-small font-medium text-navy-foreground/80">{eyebrow}</p> : null}
          <h1 className="text-display text-navy-foreground">{title}</h1>
          {description ? <p className="mt-4 text-body text-navy-foreground/80 md:text-lg">{description}</p> : null}
          {actions ? <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap">{actions}</div> : null}
          {children ? <div className="mt-7">{children}</div> : null}
        </div>
      </div>
      {variant === "video" && video && canPlay && ready ? (
        <button
          type="button"
          onClick={() => { const v = ref.current; if (!v) return; if (v.paused) { void v.play(); setPaused(false); } else { v.pause(); setPaused(true); } }}
          className="absolute bottom-4 end-4 inline-flex h-11 w-11 items-center justify-center rounded-full bg-navy/60 text-navy-foreground backdrop-blur hover:bg-navy/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={paused ? (locale === "ar" ? "تشغيل الفيديو" : "Play video") : (locale === "ar" ? "إيقاف الفيديو" : "Pause video")}
        >
          {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
        </button>
      ) : null}
    </header>
  );
}
```

- [ ] **Step 3: Implement the other three**

```tsx
// components/ui/section.tsx
import * as React from "react";
import { cn } from "@/lib/utils";

export interface SectionProps extends React.HTMLAttributes<HTMLElement> { tone?: "default" | "surface" | "navy" }

/** The one section rhythm: py-14 on phones, py-24 on desktop, standard container. */
export function Section({ tone = "default", className, children, ...props }: SectionProps) {
  return (
    <section className={cn("py-14 md:py-24", tone === "surface" && "bg-surface", tone === "navy" && "bg-navy text-navy-foreground", className)} {...props}>
      <div className="container px-4 sm:px-6 lg:px-8">{children}</div>
    </section>
  );
}
```

```tsx
// components/ui/media-card.tsx
"use client";
import Link from "next/link";
import Image from "next/image";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";

export interface MediaCardProps {
  href: string; image: { src: string; alt: string }; title: React.ReactNode;
  description?: React.ReactNode; meta?: React.ReactNode; className?: string; sizes?: string;
}

/** Photo tile used for intents, services and categories. The whole card is the link. */
export function MediaCard({ href, image, title, description, meta, className, sizes = "(min-width:1024px) 25vw, 50vw" }: MediaCardProps) {
  return (
    <Link href={href} className={cn("group relative isolate flex aspect-[4/5] flex-col justify-end overflow-hidden rounded-lg bg-navy text-navy-foreground shadow-sm outline-none transition-shadow hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring sm:aspect-[4/3]", className)}>
      <Image src={image.src} alt={image.alt} fill sizes={sizes} className="-z-20 object-cover transition-transform duration-500 group-hover:scale-[1.03]" />
      <div className="absolute inset-0 -z-10 bg-gradient-to-t from-navy via-navy/40 to-transparent" />
      <div className="p-4 md:p-5">
        {meta ? <p className="mb-1 text-caption text-navy-foreground/80">{meta}</p> : null}
        <h3 className="flex items-center gap-2 text-h3 text-navy-foreground">
          {title}
          <ArrowLeft className="h-4 w-4 opacity-0 transition-opacity group-hover:opacity-100 ltr:rotate-180" />
        </h3>
        {description ? <p className="mt-1 line-clamp-2 text-small text-navy-foreground/80">{description}</p> : null}
      </div>
    </Link>
  );
}
```
(Note `ArrowLeft` points "forward" in RTL, so it rotates in LTR.)

```tsx
// components/ui/trust-row.tsx
import * as React from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export function TrustRow({ items, tone = "default", className }: { items: { icon: LucideIcon; label: React.ReactNode }[]; tone?: "default" | "onNavy"; className?: string }) {
  return (
    <ul className={cn("flex flex-wrap gap-x-5 gap-y-2 text-small", tone === "onNavy" ? "text-navy-foreground/85" : "text-muted-foreground", className)}>
      {items.map(({ icon: Icon, label }, i) => (
        <li key={i} className="inline-flex items-center gap-1.5">
          <Icon className={cn("h-4 w-4", tone === "onNavy" ? "text-navy-foreground" : "text-primary")} aria-hidden />
          <span>{label}</span>
        </li>
      ))}
    </ul>
  );
}
```

- [ ] **Step 4: Verify + commit**

```bash
npx tsc --noEmit && npx vitest run
git add frontend-client/components/ui/page-hero.tsx frontend-client/components/ui/section.tsx frontend-client/components/ui/media-card.tsx frontend-client/components/ui/trust-row.tsx
git commit -m "feat(ui): PageHero (video/photo/navy/compact), Section, MediaCard, TrustRow"
```

---

### Task 7: Interaction primitives — StickyActionBar, BottomSheet, Table, CardGridSkeleton

**Files:** Create `components/ui/sticky-action-bar.tsx`, `bottom-sheet.tsx`, `table.tsx`, `card-grid-skeleton.tsx`

- [ ] **Step 1: Implement**

```tsx
// components/ui/sticky-action-bar.tsx
import * as React from "react";
import { cn } from "@/lib/utils";

/** Thumb-reach primary actions on phones; hidden from md up (pages show inline actions there). */
export function StickyActionBar({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <>
      <div className="h-20 md:hidden" aria-hidden />
      <div className={cn("fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur md:hidden", className)}>
        <div className="flex gap-2 [&>*]:flex-1">{children}</div>
      </div>
    </>
  );
}
```

```tsx
// components/ui/bottom-sheet.tsx
"use client";
import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

/** Bottom sheet on phones, centred dialog from md up. Filters, sorts, pickers. */
export function BottomSheet({ open, onOpenChange, title, children, footer, closeLabel }: {
  open: boolean; onOpenChange: (o: boolean) => void; title: React.ReactNode; children: React.ReactNode; footer?: React.ReactNode; closeLabel: string;
}) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-navy/50 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content className={cn(
          "fixed inset-x-0 bottom-0 z-50 flex max-h-[85svh] flex-col rounded-t-lg border border-border bg-card text-card-foreground shadow-lg outline-none",
          "md:inset-x-auto md:bottom-auto md:start-1/2 md:top-1/2 md:w-full md:max-w-lg md:-translate-y-1/2 md:rounded-lg md:ltr:-translate-x-1/2 md:rtl:translate-x-1/2",
        )}>
          <div className="mx-auto mt-2 h-1.5 w-10 rounded-full bg-border-strong md:hidden" aria-hidden />
          <div className="flex items-center justify-between border-b border-border px-5 py-4">
            <DialogPrimitive.Title className="text-h3">{title}</DialogPrimitive.Title>
            <DialogPrimitive.Close className="inline-flex h-11 w-11 items-center justify-center rounded text-muted-foreground hover:bg-muted" aria-label={closeLabel}><X className="h-5 w-5" /></DialogPrimitive.Close>
          </div>
          <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
          {footer ? <div className="border-t border-border px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">{footer}</div> : null}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
```

```tsx
// components/ui/table.tsx
import * as React from "react";
import { cn } from "@/lib/utils";

export const Table = ({ className, ...p }: React.HTMLAttributes<HTMLTableElement>) => (
  <div className="w-full overflow-x-auto rounded-md border border-border bg-card"><table className={cn("w-full text-small", className)} {...p} /></div>
);
export const THead = (p: React.HTMLAttributes<HTMLTableSectionElement>) => <thead className="bg-surface text-muted-foreground" {...p} />;
export const TBody = (p: React.HTMLAttributes<HTMLTableSectionElement>) => <tbody className="divide-y divide-border" {...p} />;
export const TR = ({ className, ...p }: React.HTMLAttributes<HTMLTableRowElement>) => <tr className={cn("hover:bg-surface/60", className)} {...p} />;
export const TH = ({ className, ...p }: React.ThHTMLAttributes<HTMLTableCellElement>) => <th className={cn("px-4 py-3 text-start font-medium", className)} {...p} />;
export const TD = ({ className, ...p }: React.TdHTMLAttributes<HTMLTableCellElement>) => <td className={cn("px-4 py-3 align-middle", className)} {...p} />;
```

```tsx
// components/ui/card-grid-skeleton.tsx
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export function CardGridSkeleton({ count = 6, media = true, className }: { count?: number; media?: boolean; className?: string }) {
  return (
    <div className={cn("grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-5 lg:grid-cols-4", className)} aria-busy="true">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="overflow-hidden rounded-md border border-border bg-card">
          {media ? <Skeleton className="aspect-[4/3] w-full rounded-none" /> : null}
          <div className="space-y-2 p-4"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-3 w-1/2" /></div>
        </div>
      ))}
    </div>
  );
}
```
Check `components/ui/skeleton.tsx` exports `Skeleton` with `className` (it does — 21 lines); check `tw-animate-css`/`animate-in` availability with `grep -n "animate-in" -r components/ui | head -2` — if absent, drop the `data-[state=open]:animate-in…` classes.

- [ ] **Step 2: Verify + commit**

```bash
npx tsc --noEmit && npx vitest run
git add frontend-client/components/ui/sticky-action-bar.tsx frontend-client/components/ui/bottom-sheet.tsx frontend-client/components/ui/table.tsx frontend-client/components/ui/card-grid-skeleton.tsx
git commit -m "feat(ui): StickyActionBar, BottomSheet, Table, CardGridSkeleton"
```

---

### Task 8: Site shell — Header, UtilityBar, MobileDrawer, Footer on site-nav

**Files:** Modify `components/layout/Header.tsx`, `UtilityBar.tsx`, `MobileDrawer.tsx`, `Footer.tsx`

**Interfaces:** Consumes `MAIN_NAV, PRIMARY_CTA, INTENT_TILES, UTILITY_LINKS, FOOTER_COLUMNS, FOOTER_TAGLINE, pick` (Task 5); `ACCOUNT_NAV` header subset is NOT used yet — the header account menu links are listed below literally.

Shared icon map — create inside `components/layout/nav-icons.ts`:
```ts
import { Boxes, Building2, Wrench, Box, FileText, Calculator, Images, BookOpen, Newspaper, Tag, Receipt, Info, LifeBuoy, Building, ShieldCheck, Gift, ScrollText, Lock, type LucideIcon } from "lucide-react";
import type { IconKey } from "@/lib/navigation/site-nav";
export const NAV_ICONS: Record<IconKey, LucideIcon> = {
  parts: Boxes, install: Building2, maintenance: Wrench, cabin: Box, project: FileText, calculator: Calculator,
  gallery: Images, guide: BookOpen, blog: Newspaper, brand: Tag, price: Receipt, howto: Info, help: LifeBuoy,
  about: Building, warranty: ShieldCheck, rewards: Gift, terms: ScrollText, privacy: Lock,
};
```

- [ ] **Step 1: Header (`Header.tsx`)** — keep: scroll elevation effect, `/` shortcut, search sheet, drawer open/close + path-change reset, cart count, auth/logout, `--header-h` contract. Replace:
  - `servicesLinks`, `navLinks`, `companyLinks` arrays → derived from `MAIN_NAV`.
  - Nav row: for each group, a group with `links.length === 0` renders a plain `Link`; otherwise a `DropdownMenu` whose trigger is the group label + `ChevronDown`, and whose content lists links (icon + label + optional description, `min-w-72`). The `parts` group keeps the existing `CategoriesMenu` mega menu as its dropdown content (pass it as the first item) — do not rewrite `CategoriesMenu` itself.
  - Remove the "اطلب عرض سعر لمشروعك" button and the "توصيل لكل محافظات مصر" text from the nav row.
  - Main bar end: favourites, cart, account, then `<Button variant="electric" asChild className="hidden lg:inline-flex"><Link href={PRIMARY_CTA.href}>{pick(PRIMARY_CTA.label, locale)}</Link></Button>`.
  - Account dropdown (logged in): `نظرة عامة /account` · `طلباتي /orders` · `خدماتي /service-requests` · separator · logout. Logged out: one `تسجيل الدخول` link + `إنشاء حساب` outline button (existing).
  - Active state: a group is active when `pathname` starts with its `href` or any link's href path.
  - Pass `MAIN_NAV`/`INTENT_TILES` usage into `MobileDrawer` by import (drawer imports config itself; Header passes only `open`, `onClose`, `isActive`, user/session props it already passes).
  - Mobile bar (`< lg`): menu · logo · search icon · cart · account icon. Heights `h-14`. All icon buttons `h-11 w-11`.

- [ ] **Step 2: UtilityBar** — links become `UTILITY_LINKS` (help, about) + existing phone/WhatsApp/language/theme. Remove "كيف يعمل" and "الدعم" from it.

- [ ] **Step 3: MobileDrawer** — keep: focus trap, escape, body-scroll lock, profile header, phone/lang/theme footer. Structure:
  1. Profile header (existing).
  2. `INTENT_TILES` as a 2-column grid of `h-20` tiles (icon + label, `bg-surface rounded-md`); the 5th tile spans 2 columns. Each tile `Link`.
  3. Collapsible sections per `MAIN_NAV` group that has links (label row → links list). Studio is a plain row.
  4. If logged in: account rows — `/account`, `/orders`, `/service-requests`, `/wallet`, `/favorites`.
  5. `UTILITY_LINKS` rows.
  6. Footer: phone, language, theme (existing).
  Replace the hardcoded `#0B1226` / `white` classes with `bg-navy text-navy-foreground` / tokens.

- [ ] **Step 4: Footer** — `bg-navy text-navy-foreground`. Top: logo (mono, `text-navy-foreground`) + `FOOTER_TAGLINE`. Trust band (`TrustRow tone="onNavy"`): ★ rating (existing review summary if available in props, else omit star item), `ضمان مكتوب`, `توصيل لكل المحافظات`, `دفع آمن بالتحويل البنكي`. Grid: `grid-cols-2 md:grid-cols-4` of `FOOTER_COLUMNS` (filter `/projects-gallery` when `!showProjectsGallery`). Contact block + socials (existing code, restyled with tokens). Bottom bar: copyright. Links `text-navy-foreground/75 hover:text-navy-foreground`, rows `py-1.5` (tap-friendly).

- [ ] **Step 5: Verify**

```bash
npx tsc --noEmit && npx vitest run && npx next build 2>&1 | tail -5
npm run dev   # then screenshot / and /items at 390 and 1440, ar + en, light + dark
```
Expected: green; header shows 6 groups + electric CTA on desktop; drawer leads with 5 tiles; footer navy with 4 columns; English flips LTR.

- [ ] **Step 6: Commit**

```bash
git add frontend-client/components/layout/Header.tsx frontend-client/components/layout/UtilityBar.tsx frontend-client/components/layout/MobileDrawer.tsx frontend-client/components/layout/Footer.tsx frontend-client/components/layout/nav-icons.ts
git commit -m "feat(shell): intent-based header, drawer with intent tiles, navy footer — all from site-nav"
```

---

### Task 9: Account hub — route group, AccountShell, overview

**Files:**
- Create: `lib/navigation/account-nav.ts` (+ `.test.ts`), `lib/account/summary.ts` (+ `.test.ts`), `components/account/AccountShell.tsx`, `app/(account)/layout.tsx`, `app/(account)/account/page.tsx`
- Move: `app/{orders,cabin-orders,project-orders,projects,returns,service-requests,maintenance,wallet,rewards,favorites,support,profile}` → `app/(account)/…`

**Interfaces:**
```ts
// account-nav.ts
export type AccountNavItem = { id: string; href: string; label: L; icon: AccountIconKey; tabs?: { href: string; label: L }[] }
export type AccountIconKey = 'overview'|'orders'|'projects'|'designs'|'services'|'wallet'|'favorites'|'support'|'profile'
export const ACCOUNT_NAV: AccountNavItem[]
export function activeAccountItem(pathname: string): AccountNavItem | undefined
export function shouldShowAccountShell(pathname: string, isAuthenticated: boolean): boolean
// summary.ts
export type AccountSummary = { activeOrders: number; openServiceRequests: number; activeContracts: number; walletBalance: number | null; tierName: string | null }
export function summarizeAccount(input: { orders?: { status?: string }[]; serviceRequests?: { status?: string }[]; contracts?: { status?: string }[]; wallet?: { balance?: number } | null; loyalty?: { enabled?: boolean; tier?: { name?: string } | string | null } | null }): AccountSummary
```

- [ ] **Step 1: Failing tests**

```ts
// lib/navigation/account-nav.test.ts
import { describe, it, expect } from 'vitest'
import { ACCOUNT_NAV, activeAccountItem, shouldShowAccountShell } from './account-nav'

describe('account nav', () => {
  it('has the nine hub items in order', () => {
    expect(ACCOUNT_NAV.map((i) => i.id)).toEqual(['overview', 'orders', 'projects', 'designs', 'services', 'wallet', 'favorites', 'support', 'profile'])
  })
  it('orders tabs cover parts, cabins, projects, returns', () => {
    expect(ACCOUNT_NAV[1].tabs!.map((t) => t.href)).toEqual(['/orders', '/cabin-orders', '/project-orders', '/returns'])
  })
  it.each([
    ['/orders/abc', 'orders'], ['/cabin-orders', 'orders'], ['/returns/1', 'orders'], ['/maintenance', 'services'],
    ['/rewards', 'wallet'], ['/account', 'overview'], ['/projects/9', 'projects'],
  ])('%s → %s', (p, id) => expect(activeAccountItem(p)?.id).toBe(id))
  it('hides the shell for logged-out visitors and for flow pages', () => {
    expect(shouldShowAccountShell('/favorites', false)).toBe(false)
    expect(shouldShowAccountShell('/rewards', false)).toBe(false)
    expect(shouldShowAccountShell('/projects/new', true)).toBe(false)
    expect(shouldShowAccountShell('/returns/new/123', true)).toBe(false)
    expect(shouldShowAccountShell('/support/new', true)).toBe(false)
    expect(shouldShowAccountShell('/orders', true)).toBe(true)
    expect(shouldShowAccountShell('/orders/1/invoice', true)).toBe(false)
  })
})
```

```ts
// lib/account/summary.test.ts
import { describe, it, expect } from 'vitest'
import { summarizeAccount } from './summary'

describe('summarizeAccount', () => {
  it('counts only in-flight items', () => {
    expect(summarizeAccount({
      orders: [{ status: 'PENDING' }, { status: 'SHIPPED' }, { status: 'DELIVERED' }, { status: 'CANCELLED' }],
      serviceRequests: [{ status: 'SCHEDULED' }, { status: 'COMPLETED' }, { status: 'DECLINED' }],
      contracts: [{ status: 'ACTIVE' }, { status: 'EXPIRED' }],
      wallet: { balance: 250 },
      loyalty: { enabled: true, tier: { name: 'Gold' } },
    })).toEqual({ activeOrders: 2, openServiceRequests: 1, activeContracts: 1, walletBalance: 250, tierName: 'Gold' })
  })
  it('tolerates failed/missing sources', () => {
    expect(summarizeAccount({})).toEqual({ activeOrders: 0, openServiceRequests: 0, activeContracts: 0, walletBalance: null, tierName: null })
  })
})
```

- [ ] **Step 2:** `npx vitest run lib/navigation/account-nav.test.ts lib/account` → FAIL.

- [ ] **Step 3: Implement**

```ts
// lib/navigation/account-nav.ts
import type { L } from './site-nav'

export type AccountIconKey = 'overview' | 'orders' | 'projects' | 'designs' | 'services' | 'wallet' | 'favorites' | 'support' | 'profile'
export type AccountNavItem = { id: string; href: string; label: L; icon: AccountIconKey; tabs?: { href: string; label: L }[] }

export const ACCOUNT_NAV: AccountNavItem[] = [
  { id: 'overview', href: '/account', icon: 'overview', label: { ar: 'نظرة عامة', en: 'Overview' } },
  { id: 'orders', href: '/orders', icon: 'orders', label: { ar: 'طلباتي', en: 'My orders' }, tabs: [
    { href: '/orders', label: { ar: 'قطع غيار', en: 'Parts' } },
    { href: '/cabin-orders', label: { ar: 'كبائن', en: 'Cabins' } },
    { href: '/project-orders', label: { ar: 'مشاريع', en: 'Projects' } },
    { href: '/returns', label: { ar: 'مرتجعات', en: 'Returns' } },
  ] },
  { id: 'projects', href: '/projects', icon: 'projects', label: { ar: 'مشاريعي وعروض الأسعار', en: 'My projects & quotes' } },
  { id: 'designs', href: '/studio/designs', icon: 'designs', label: { ar: 'تصميماتي', en: 'My designs' } },
  { id: 'services', href: '/service-requests', icon: 'services', label: { ar: 'خدماتي', en: 'My services' }, tabs: [
    { href: '/service-requests', label: { ar: 'طلبات الخدمة', en: 'Service requests' } },
    { href: '/maintenance', label: { ar: 'عقود الصيانة', en: 'Maintenance contracts' } },
  ] },
  { id: 'wallet', href: '/wallet', icon: 'wallet', label: { ar: 'المحفظة والمكافآت', en: 'Wallet & rewards' }, tabs: [
    { href: '/wallet', label: { ar: 'المحفظة', en: 'Wallet' } },
    { href: '/rewards', label: { ar: 'المكافآت', en: 'Rewards' } },
  ] },
  { id: 'favorites', href: '/favorites', icon: 'favorites', label: { ar: 'المفضلة', en: 'Favorites' } },
  { id: 'support', href: '/support', icon: 'support', label: { ar: 'الدعم', en: 'Support' } },
  { id: 'profile', href: '/profile', icon: 'profile', label: { ar: 'الملف الشخصي', en: 'Profile' } },
]

const under = (pathname: string, href: string) => pathname === href || pathname.startsWith(href + '/')

export function activeAccountItem(pathname: string): AccountNavItem | undefined {
  return ACCOUNT_NAV.find((i) => under(pathname, i.href) || i.tabs?.some((t) => under(pathname, t.href)))
}

/** Focused flows and print views render without the hub chrome. */
const BARE = [/^\/projects\/new$/, /^\/returns\/new\//, /^\/support\/new$/, /\/invoice$/, /\/print$/]

export function shouldShowAccountShell(pathname: string, isAuthenticated: boolean): boolean {
  if (!isAuthenticated) return false
  return !BARE.some((r) => r.test(pathname))
}
```

```ts
// lib/account/summary.ts
const DONE_ORDER = new Set(['DELIVERED', 'COMPLETED', 'CANCELLED', 'REJECTED', 'DELIVERY_FAILED'])
const DONE_SERVICE = new Set(['COMPLETED', 'CANCELLED', 'DECLINED'])
const up = (s?: string) => (s ?? '').toUpperCase()

export type AccountSummary = { activeOrders: number; openServiceRequests: number; activeContracts: number; walletBalance: number | null; tierName: string | null }

export function summarizeAccount(input: {
  orders?: { status?: string }[]; serviceRequests?: { status?: string }[]; contracts?: { status?: string }[]
  wallet?: { balance?: number } | null; loyalty?: { enabled?: boolean; tier?: { name?: string } | string | null } | null
}): AccountSummary {
  const tier = input.loyalty?.enabled ? input.loyalty.tier : null
  return {
    activeOrders: (input.orders ?? []).filter((o) => !DONE_ORDER.has(up(o.status))).length,
    openServiceRequests: (input.serviceRequests ?? []).filter((r) => !DONE_SERVICE.has(up(r.status))).length,
    activeContracts: (input.contracts ?? []).filter((c) => up(c.status) === 'ACTIVE').length,
    walletBalance: typeof input.wallet?.balance === 'number' ? input.wallet.balance : null,
    tierName: tier == null ? null : typeof tier === 'string' ? tier : tier.name ?? null,
  }
}
```
Check `LoyaltyTier` in `lib/types/index.ts` — if it is a string union, the `string` branch handles it; if it's an object, adjust the `name` key to the real field.

- [ ] **Step 4: Run tests** → PASS.

- [ ] **Step 5: Move routes into the group**

```bash
cd frontend-client && mkdir -p "app/(account)"
for r in orders cabin-orders project-orders projects returns service-requests maintenance wallet rewards favorites support profile; do git mv "app/$r" "app/(account)/$r"; done
grep -rn "from \"\.\./\|from '\.\./" "app/(account)" | head   # relative imports that now break
```
Fix any broken relative imports (prefer `@/` aliases). `app/rewards/page.tsx` exports `metadata` (server component) — fine inside a group.

- [ ] **Step 6: AccountShell + layout + overview**

```tsx
// components/account/AccountShell.tsx
"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, Package, FileText, Box, Wrench, Wallet, Heart, LifeBuoy, UserRound, ArrowRight, type LucideIcon } from "lucide-react";
import { useAuthStore } from "@/lib/store/auth.store";
import { useMounted } from "@/lib/hooks/useMounted";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { ACCOUNT_NAV, activeAccountItem, shouldShowAccountShell, type AccountIconKey } from "@/lib/navigation/account-nav";
import { pick } from "@/lib/navigation/site-nav";

const ICONS: Record<AccountIconKey, LucideIcon> = { overview: LayoutDashboard, orders: Package, projects: FileText, designs: Box, services: Wrench, wallet: Wallet, favorites: Heart, support: LifeBuoy, profile: UserRound };

export function AccountShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "";
  const { user } = useAuthStore();
  const mounted = useMounted();
  const { locale } = useI18n();
  if (!mounted || !shouldShowAccountShell(pathname, !!user)) return <>{children}</>;

  const active = activeAccountItem(pathname);
  const isOverview = pathname === "/account";
  return (
    <div className="container px-4 py-6 sm:px-6 md:py-10 lg:px-8">
      <div className="lg:grid lg:grid-cols-[16rem_1fr] lg:gap-8">
        <nav aria-label={locale === "ar" ? "حسابي" : "My account"} className="hidden lg:block">
          <ul className="sticky top-[calc(var(--header-h)+1.5rem)] space-y-1 rounded-md border border-border bg-card p-2">
            {ACCOUNT_NAV.map((item) => {
              const Icon = ICONS[item.icon];
              const on = active?.id === item.id;
              return (
                <li key={item.id}>
                  <Link href={item.href} aria-current={on ? "page" : undefined}
                    className={cn("flex h-11 items-center gap-3 rounded px-3 text-small font-medium transition-colors", on ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground")}>
                    <Icon className="h-4 w-4" aria-hidden />{pick(item.label, locale)}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="min-w-0">
          {!isOverview ? (
            <Link href="/account" className="mb-4 inline-flex h-11 items-center gap-2 text-small font-medium text-muted-foreground hover:text-foreground lg:hidden">
              <ArrowRight className="h-4 w-4 ltr:rotate-180" aria-hidden />{locale === "ar" ? "حسابي" : "My account"}
            </Link>
          ) : null}
          {active?.tabs ? (
            <div className="-mx-4 mb-6 overflow-x-auto px-4 sm:mx-0 sm:px-0">
              <div role="tablist" className="inline-flex gap-1 rounded-md border border-border bg-surface p-1">
                {active.tabs.map((t) => {
                  const on = pathname === t.href || pathname.startsWith(t.href + "/");
                  return (
                    <Link key={t.href} href={t.href} role="tab" aria-selected={on}
                      className={cn("inline-flex h-10 items-center whitespace-nowrap rounded px-4 text-small font-medium", on ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground")}>
                      {pick(t.label, locale)}
                    </Link>
                  );
                })}
              </div>
            </div>
          ) : null}
          {children}
        </div>
      </div>
    </div>
  );
}
```
Verify `useMounted` exists at `@/lib/hooks/useMounted` (Header imports it — yes).

```tsx
// app/(account)/layout.tsx
import { AccountShell } from "@/components/account/AccountShell";
export default function AccountLayout({ children }: { children: React.ReactNode }) {
  return <AccountShell>{children}</AccountShell>;
}
```

Overview page `app/(account)/account/page.tsx` (`"use client"`):
- `const { ready } = useRequireAuth();` → `ListPageSkeleton` until ready.
- Load with `Promise.allSettled([apiClient.getOrders(), apiClient.getCabinOrders(), apiClient.getMyServiceRequests(), apiClient.getMyMaintenanceContracts(), apiClient.getWallet(), apiClient.getMyLoyalty()])`; normalise orders with `(d as any).data ?? d` (as `app/(account)/orders/page.tsx` does); concat parts + cabin orders into `orders`; pass to `summarizeAccount`.
- Render: greeting `text-h1` (`أهلاً، {user.name}`); 4 `Stat` tiles in `grid-cols-2 lg:grid-cols-4` (active orders → `/orders`, open service requests → `/service-requests`, active contracts → `/maintenance`, wallet balance via `formatCurrency` → `/wallet`; omit the wallet tile when `walletBalance === null`); then on mobile only (`lg:hidden`) the full `ACCOUNT_NAV` (minus overview) as large list rows (`h-14`, icon, label, chevron with `rtl:rotate-180`), then quick actions: `احجز معاينة` (electric, `/services/book`), `اطلب عرض سعر لمشروع` (outline, `/projects/new`), `تصفح قطع الغيار` (ghost, `/categories`).
- If every promise rejected → `ErrorState` with retry.

- [ ] **Step 7: Verify + commit**

```bash
npx tsc --noEmit && npx vitest run && npx next build 2>&1 | grep -E "○|●|ƒ" | grep -E "/(account|orders|wallet|rewards|favorites|projects)" | head
```
Expected: routes still at `/orders`, `/wallet`, … plus new `/account`. Then manually: logged in → `/orders` shows sidebar (desktop) and tabs; `/projects/new` has no shell; logged out `/rewards` renders without shell.

```bash
git add -A "frontend-client/app/(account)" frontend-client/app/orders frontend-client/app/cabin-orders frontend-client/app/project-orders frontend-client/app/projects frontend-client/app/returns frontend-client/app/service-requests frontend-client/app/maintenance frontend-client/app/wallet frontend-client/app/rewards frontend-client/app/favorites frontend-client/app/support frontend-client/app/profile frontend-client/components/account frontend-client/lib/navigation/account-nav.ts frontend-client/lib/navigation/account-nav.test.ts frontend-client/lib/account
git commit -m "feat(account): account hub — route group, AccountShell with sidebar/tabs, /account overview"
```

---

### Task 10: Public help center + legacy redirect

**Files:** Create `app/help/page.tsx`, `app/help/HelpContent.tsx`; Modify `app/design-cabin/review/page.tsx`

~~- [ ] **Step 1: Redirect** — replace `app/design-cabin/review/page.tsx` body with:~~ **SUPERSEDED (controller ruling 2026-10-05): /design-cabin/review stays live — it is the Studio's cabin-order submit step; do NOT redirect. See spec §3.**
```tsx
import { permanentRedirect } from "next/navigation";
/** Legacy cabin-designer review step: the Cabin Studio replaced it. */
export default function DesignCabinReviewPage() { permanentRedirect("/studio"); }
```
Delete any now-unused components only imported by that page (`grep -rn` the old imports first; leave shared ones).

- [ ] **Step 2: `/help`** — `page.tsx` (server) exports `metadata = { title: "مركز المساعدة", description: "إجابات أسئلة الطلب والدفع والشحن والضمان والمرتجعات، وطرق التواصل مع مونترا.", alternates: { canonical: "/help" } }` and renders `<HelpContent />` (client). `HelpContent`:
  - `PageHero variant="navy"` title `مركز المساعدة` / `Help center`, description `إجابات سريعة، ولو محتاج حد — إحنا موجودين.`
  - Contact cards (3, `grid md:grid-cols-3`): phone (from `useSiteConfig().contact.phonePrimary`, `tel:`), WhatsApp (reuse whatever `WhatsAppButton.tsx` uses to build its link), open a ticket (`/support/new`, note "يتطلب تسجيل الدخول").
  - FAQ groups (native `<details>` with `rounded-md border bg-card`, summary `h-14`), 4 groups × 3 Q&As written in Egyptian-professional Arabic with English ternaries: الطلب والدفع (bank transfer full or deposit — no cash on delivery; deposit settles after delivery), الشحن والتوصيل (all governorates; shipping invoiced separately when applicable — phrase generally: "تكلفة الشحن بتتحدد حسب حجم الطلب والمحافظة"), الضمان والمرتجعات (link `/warranty`, returns from the order page), الخدمات (inspection fee deducted from execution; maintenance contracts monthly). Keep facts to these; do not invent prices or durations.
  - Links row: `/warranty`, `/terms`, `/privacy`, `/support` (my tickets).

- [ ] **Step 3: Verify + commit**

```bash
npx vitest run lib/navigation && npx tsc --noEmit
git add frontend-client/app/help frontend-client/app/design-cabin/review/page.tsx
git commit -m "feat(help): public help center; retire legacy cabin review page (308 → /studio)"
```

---

### Task 11: Media manifest + generation pipeline (needs `OPENAI_API_KEY`)

**Files:** Create `scripts/media/brief.ts`, `scripts/media/generate.ts` (repo root), `frontend-client/lib/media.ts`, `lib/media.test.ts`, `frontend-client/public/media/*`

**Interfaces:**
```ts
export type MediaId = 'hero' | 'intent-parts' | 'intent-install' | 'intent-maintenance' | 'intent-cabin' | 'install-site' | 'install-lobby' | 'maint-technician' | 'maint-machine-room' | 'maint-control' | 'cabin-luxury' | 'cabin-residential' | 'cabin-panoramic' | 'about-team' | 'about-hq' | 'contractors-site' | 'help' | 'empty-state'
export const MEDIA: Record<MediaId, { src: string; alt: { ar: string; en: string } }>
export const HERO_VIDEO: { poster: string; sources: { src: string; type: string; media?: string }[] }
export function media(id: MediaId, locale: string): { src: string; alt: string }
```

- [ ] **Step 1: Pre-flight** — `echo ${OPENAI_API_KEY:+set}` must print `set` (owner provides it). If not: STOP and ask the owner. Do not proceed with placeholders.

- [ ] **Step 2: Failing test**

```ts
// lib/media.test.ts
import { existsSync } from 'node:fs'
import path from 'node:path'
import { describe, it, expect } from 'vitest'
import { MEDIA, HERO_VIDEO } from './media'

const pub = (p: string) => path.resolve(__dirname, '../public', p.replace(/^\//, ''))
describe('media manifest', () => {
  it('every still exists, is webp, and has bilingual alt', () => {
    for (const [id, m] of Object.entries(MEDIA)) {
      expect(existsSync(pub(m.src)), id).toBe(true)
      expect(m.src.endsWith('.webp'), id).toBe(true)
      expect(m.alt.ar && m.alt.en, id).toBeTruthy()
    }
  })
  it('hero video has poster + mobile and desktop mp4/webm', () => {
    expect(existsSync(pub(HERO_VIDEO.poster))).toBe(true)
    expect(HERO_VIDEO.sources).toHaveLength(4)
    for (const s of HERO_VIDEO.sources) expect(existsSync(pub(s.src)), s.src).toBe(true)
  })
})
```

- [ ] **Step 3: `scripts/media/brief.ts`** — export `STYLE` and `SHOTS`:
```ts
export const STYLE = 'Photorealistic architectural photography, 35mm, late-afternoon warm sunlight against cool deep-navy shadows, brushed stainless steel and glass, premium and calm, Egyptian/Gulf modern architecture, natural colour grade with navy (#0B1B33) shadows and subtle blue (#0A7BE8) accents, no text, no logos, no watermarks, no faces looking at the camera.'
export const SHOTS: { id: string; aspect: '16:9' | '4:3' | '1:1' | '3:4'; prompt: string }[] = [
  { id: 'hero', aspect: '16:9', prompt: 'Inside a luxurious modern elevator cabin with brushed stainless walls, mirror back wall and warm cove lighting, doors half-open onto a marble lobby of a Cairo residential tower' },
  { id: 'intent-parts', aspect: '3:4', prompt: 'Close-up of new elevator spare parts arranged on a clean steel workbench: traction sheave, door operator, control board, guide shoes' },
  { id: 'intent-install', aspect: '3:4', prompt: 'Elevator shaft under construction in a new Egyptian residential building, technician in navy uniform aligning guide rails, seen from behind' },
  { id: 'intent-maintenance', aspect: '3:4', prompt: 'Elevator technician in navy uniform inspecting an open landing door with a flashlight, seen from the side' },
  { id: 'intent-cabin', aspect: '3:4', prompt: 'Premium elevator cabin interior with wood-effect HPL panels, stainless handrail and ceiling LED panel' },
  { id: 'install-site', aspect: '4:3', prompt: 'Modern mid-rise building under construction in New Cairo at golden hour, elevator core visible' },
  { id: 'install-lobby', aspect: '4:3', prompt: 'Finished elegant residential lobby with two stainless elevator doors and marble floor' },
  { id: 'maint-technician', aspect: '4:3', prompt: 'Technician in navy uniform with tablet checking an elevator control cabinet, seen from behind' },
  { id: 'maint-machine-room', aspect: '4:3', prompt: 'Clean modern elevator machine room with gearless traction machine and controller cabinet' },
  { id: 'maint-control', aspect: '4:3', prompt: 'Macro of an elevator controller board with neat cabling, shallow depth of field' },
  { id: 'cabin-luxury', aspect: '4:3', prompt: 'Luxury elevator cabin with gold mirror stainless panels and stone floor' },
  { id: 'cabin-residential', aspect: '4:3', prompt: 'Bright residential elevator cabin with hairline stainless and soft ceiling light' },
  { id: 'cabin-panoramic', aspect: '4:3', prompt: 'Panoramic glass elevator on a modern office atrium, city view' },
  { id: 'about-team', aspect: '16:9', prompt: 'Team of engineers in navy uniforms reviewing elevator drawings around a table, seen from behind and side, modern office' },
  { id: 'about-hq', aspect: '16:9', prompt: 'Modern glass office building facade in the New Administrative Capital at dusk' },
  { id: 'contractors-site', aspect: '16:9', prompt: 'Construction site of a high-rise with cranes, engineers with hard hats reviewing plans, seen from behind' },
  { id: 'help', aspect: '16:9', prompt: 'Calm customer-support desk with headset and laptop in a bright modern office, no visible faces' },
  { id: 'empty-state', aspect: '1:1', prompt: 'Minimal empty elevator cabin with doors open, soft light, lots of negative space' },
]
export const VIDEO_PROMPT = 'Slow cinematic dolly-in toward modern elevator doors opening onto a luxurious stainless cabin with warm cove lighting, marble lobby, calm, 8 seconds, no people, no text'
```

- [ ] **Step 4: `scripts/media/generate.ts`** — OpenAI REST via `fetch` (no new dependency). Run with `npx tsx scripts/media/generate.ts [--only id,id] [--video]` from repo root:
  - Stills: `POST https://api.openai.com/v1/images/generations` with `Authorization: Bearer ${OPENAI_API_KEY}` and body `{ model: process.env.MEDIA_IMAGE_MODEL ?? 'gpt-image-1', prompt: `${STYLE} ${shot.prompt}`, n: 2, quality: 'high', size }` where size maps aspect → `16:9|4:3 → '1536x1024'`, `3:4 → '1024x1536'`, `1:1 → '1024x1024'`. Decode each `data[i].b64_json` → `frontend-client/public/media/_candidates/<id>-<n>.png`. Run shots sequentially; on HTTP 429 wait 20 s and retry (max 3).
  - `--pick id=n,...` converts the chosen candidate with sharp: `.resize({ width: 2400, withoutEnlargement: true }).webp({ quality: 82 })` → `public/media/<id>.webp`. For 16:9 shots crop to 16:9 first (`sharp(...).resize({ width: 1536, height: 864, fit: 'cover' })` before the webp step). The hero also gets `hero-poster.webp` (taken from the first video frame if the video is approved: `ffmpeg -i _candidates/hero.mp4 -frames:v 1 _candidates/hero-frame.png`).
  - `--video`: `POST https://api.openai.com/v1/videos` with `{ model: process.env.MEDIA_VIDEO_MODEL ?? 'sora-2', prompt: VIDEO_PROMPT, size: '1280x720', seconds: '8' }` → poll `GET /v1/videos/{id}` every 10 s until `status === 'completed'` (fail on `failed`) → download `GET /v1/videos/{id}/content` to `_candidates/hero.mp4`. If the owner wants 1080p and the account has `sora-2-pro`, use `size: '1792x1024'`. Then ffmpeg:
    ```bash
    ffmpeg -y -i _candidates/hero.mp4 -an -vf scale=-2:720 -c:v libx264 -crf 28 -preset slow -movflags +faststart hero-720.mp4
    ffmpeg -y -i _candidates/hero.mp4 -an -vf scale=-2:720 -c:v libvpx-vp9 -crf 38 -b:v 0 hero-720.webm
    ffmpeg -y -i _candidates/hero.mp4 -an -vf scale=-2:1080 -c:v libx264 -crf 26 -preset slow -movflags +faststart hero-1080.mp4
    ffmpeg -y -i _candidates/hero.mp4 -an -vf scale=-2:1080 -c:v libvpx-vp9 -crf 34 -b:v 0 hero-1080.webm
    ```
    Never upscale: if the source is 720p, encode the "1080" pair at the source height with `-crf 23`/`-crf 30` (keep the file names). Check sizes: mobile ≤ 1.2 MB, desktop ≤ 3 MB; raise `-crf` by 2 and re-encode if over.
  - Check the current OpenAI API reference for `/v1/images/generations` and `/v1/videos` request fields before the first run (they change); first run `--only hero` to check cost/quality.
  - Add `frontend-client/public/media/_candidates/` to `.gitignore`.

- [ ] **Step 5: Owner approval gate** — build a contact sheet HTML (all candidates, labelled `id-n`) and publish it as an Artifact; owner picks per shot (or asks for regenerations). **Do not continue until approved.** Then run `--pick`.

- [ ] **Step 6: `lib/media.ts`** — write `MEDIA` with each `src: '/media/<id>.webp'` and bilingual alt describing the image (e.g. hero: `{ ar: 'كابينة مصعد فاخرة بأبواب مفتوحة على مدخل رخامي', en: 'Luxury elevator cabin opening onto a marble lobby' }`); `HERO_VIDEO = { poster: '/media/hero-poster.webp', sources: [ { src: '/media/hero-1080.webm', type: 'video/webm', media: '(min-width: 768px)' }, { src: '/media/hero-1080.mp4', type: 'video/mp4', media: '(min-width: 768px)' }, { src: '/media/hero-720.webm', type: 'video/webm' }, { src: '/media/hero-720.mp4', type: 'video/mp4' } ] }`; `media(id, locale)` returns `{ src, alt: locale === 'ar' ? alt.ar : alt.en }`.

- [ ] **Step 7:** `npx vitest run lib/media.test.ts` → PASS. Confirm nginx serves `/media/*.mp4` with long cache (check `nginx/` config for a `location` covering static files; add `location /media/ { expires 30d; add_header Cache-Control "public, immutable"; }` in the client server block if missing).

- [ ] **Step 8: Commit**

```bash
git add scripts/media frontend-client/lib/media.ts frontend-client/lib/media.test.ts frontend-client/public/media/*.webp frontend-client/public/media/*.mp4 frontend-client/public/media/*.webm .gitignore
git commit -m "feat(media): art-directed photo set + hero video, single media manifest"
```

---

### Task 12: Drawer intent tiles get photos

**Files:** Modify `components/layout/MobileDrawer.tsx`

- [ ] **Step 1:** Map tile icon → media id (`parts→intent-parts`, `install→intent-install`, `maintenance→intent-maintenance`, `cabin→intent-cabin`, `project→contractors-site`); render each tile as a small `MediaCard`-style link (`aspect-[16/10]`, `sizes="50vw"`), keeping the 5th tile full width.
- [ ] **Step 2:** `npx tsc --noEmit && npx vitest run`; screenshot drawer at 390px.
- [ ] **Step 3:** `git add frontend-client/components/layout/MobileDrawer.tsx && git commit -m "feat(shell): photo intent tiles in mobile drawer"`

---

### Task 13: Design-system documentation

**Files:** Rewrite `frontend-client/MONTRA_DESIGN_SYSTEM.md`; replace body of root `MONTRA_REDESIGN_CONTRACT.md` with a one-paragraph pointer.

- [ ] **Step 1:** New `MONTRA_DESIGN_SYSTEM.md` sections (concise, ≤ 250 lines): 1 Brand & audience (full elevator company; owner brief); 2 Tokens table (incl. navy, ink alias, electric rule); 3 Type scale utilities + IBM Plex + no Arabic tracking; 4 Geometry/depth/spacing (exact values from spec §6); 5 Primitives catalogue with one-line usage each (Button incl. `touch`, Card, Badge, StatusBadge+`statusTone`, PageHero, PageHeader (`size`), Section, SectionHeader, MediaCard, TrustRow, StickyActionBar, BottomSheet, Table, CardGridSkeleton, EmptyState, ErrorState, Stat); 6 Templates (spec §5 table); 7 Mobile rules; 8 Navigation & IA (point to `lib/navigation/*`; never hardcode nav links in pages); 9 Media (`lib/media.ts` only); 10 i18n/RTL rules (unchanged + "no `dir` literals"); 11 Drift guard (`lib/design-lint`, ratchet, how to lower baseline); 12 Definition of done.
- [ ] **Step 2:** Root contract → `# Superseded\n\nThe design contract now lives in frontend-client/MONTRA_DESIGN_SYSTEM.md (2026-10-05 redesign).`
- [ ] **Step 3:** `git add frontend-client/MONTRA_DESIGN_SYSTEM.md MONTRA_REDESIGN_CONTRACT.md && git commit -m "docs(design): rewrite design system for the unified redesign"`

---

### Task 14: Wave 0 verification & local merge

- [ ] **Step 1: Full checks**

```bash
cd frontend-client
npx tsc --noEmit
npx vitest run                       # all suites incl. design guard
npm run lint
npx next build
```
All must pass; record counts.

- [ ] **Step 2: Screenshot pass** — `npm run dev`; with Chrome DevTools MCP capture `/`, `/items`, `/services/installation`, `/help`, `/account`, `/orders` (logged in), `/rewards` (logged out) at 390×844 and 1440×900, in ar/light, ar/dark, en/light. Check: header groups, CTA, drawer, footer, account shell/tabs, no horizontal scroll (`document.documentElement.scrollWidth <= innerWidth`), focus ring visible on tab.

- [ ] **Step 3: Playwright** — run the repo's Playwright suite (`/Users/mahmoodmakhloof/Projects/elevator-ecommerce/e2e`, see its README / memory note "9 Playwright") and fix any selector that relied on removed header text (e.g. "اطلب عرض سعر لمشروعك").

- [ ] **Step 4: Merge locally (no push)**

```bash
cd /Users/mahmoodmakhloof/Projects/elevator-ecommerce
git merge --no-ff feature/redesign-foundation -m "Merge Wave 0: unified redesign foundation"
```
Then write Wave 1 plans (FE-1/FE-2/FE-3) against the merged foundation.
