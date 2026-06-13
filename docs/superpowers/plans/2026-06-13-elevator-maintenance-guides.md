# Elevator Maintenance Guides + Chatbot KB — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the reference book "فن التعامل مع أعطال المصاعد" into original, Arabic-first SEO maintenance-guide pages (hub + per-component routes) backed by a single structured content source that also powers the chatbot's maintenance consultation.

**Architecture:** One structured TypeScript source of truth in `frontend-client/content/guides/` (pure data, no Next/React imports). The Next.js App Router renders it into static guide pages with full SEO (JSON-LD HowTo/FAQ/Breadcrumb/TechArticle, sitemap, robots, Open Graph). A `tsx` generation script derives a condensed knowledge base + lookup data into `backend/src/chat/knowledge/maintenance-guides.generated.ts`, which the chatbot injects into its system prompt and exposes via a new `get_maintenance_guide` tool. Each guide links to matching catalog parts (via `/client/items` search) to convert technician traffic into buyers.

**Tech Stack:** Next.js 16.0.3 (App Router, RSC), TypeScript, Tailwind + existing Montra UI components, vitest (new, content-model tests), NestJS + Jest (backend chatbot), Google Gemini (existing LLM), Prisma/MySQL (catalog).

**Branch:** Build on a NEW branch `feature/maintenance-guides` cut from `feature/chatbot-persistence` (the branch that actually contains the chat module — the current `feature/ai-chatbot` does NOT). See Task 1.

**Reference source (read-only):** `/Users/mahmoodmakhloof/Projects/elevator-ecommerce/references/573606190-فن-التعامل-مع-أعطال-المصاعد.txt` — corrupted PDF extraction (presentation-form Arabic, dropped letters, repeated `www.facebook/controlpower/` header/footer). **It is a knowledge source only.** All published content is rewritten in our own words under the Montra brand; strip every source/author/competitor reference (never mention `controlpower`, the author, or the competitor "كارتة الحماية" product).

**Spec:** `docs/superpowers/specs/2026-06-13-elevator-maintenance-guides-design.md`

---

## Conventions used throughout this plan

- **The 7 real catalog categories** (Arabic, from `backend/src/chat/knowledge/elevator-faults-kb.ts → CATALOG_CATEGORIES`): `محركات`, `أبواب`, `لوحات تحكم`, `كابلات`, `قضبان`, `معدات سلامة`, `إكسسوارات`. Every guide's `relatedPartCategories` MUST be a subset of these exact strings.
- **The 5 steps** (always in this order, these exact keys): `identify` (تحديد العطل), `isolate` (حصر العطل), `cause` (سبب العطل), `repair` (إصلاح العطل), `follow_up` (متابعة العطل).
- **Guide pages are Server Components** (no `"use client"`, no framer-motion) so the full text + JSON-LD is server-rendered for crawlers. The existing client-component marketing pages (e.g. `WarrantyContent.tsx`) are a styling reference only.
- **Commit after every task.** Use the exact commit messages given.

---

## File Structure (created/modified)

```
frontend-client/
  vitest.config.ts                          # CREATE (Task 2)
  content/guides/
    types.ts                                # CREATE (Task 2) — MaintenanceGuide + sub-types + validateGuides
    index.ts                                # CREATE (Task 2) — ALL_GUIDES, bySlug, byCategory
    index.test.ts                           # CREATE (Task 2) — vitest invariants
    overload.data.ts                        # CREATE (Task 3) — الأوفرلود (worked example/template)
    contactor.data.ts                       # CREATE (Task 10) — الكونتاكتور (2nd worked guide)
    <component>.data.ts × ~22               # CREATE (Tasks 14–16) — remaining guides
  components/guides/
    GuideSteps.tsx                          # CREATE (Task 4)
    SafetyCallout.tsx                       # CREATE (Task 4)
    GuideFaq.tsx                            # CREATE (Task 4)
    RelatedParts.tsx                        # CREATE (Task 5)
    GuideJsonLd.tsx                         # CREATE (Task 6)
    GuideArticle.tsx                        # CREATE (Task 7)
    GuideHubGrid.tsx                        # CREATE (Task 8)
  app/
    دليل-صيانة-المصاعد/
      page.tsx                              # CREATE (Task 8) — hub
      [slug]/page.tsx                       # CREATE (Task 7) — guide route
    sitemap.ts                              # CREATE (Task 9)
    robots.ts                               # CREATE (Task 9)

scripts/
  generate-chatbot-kb.ts                    # CREATE (Task 11) — tsx generator

backend/src/chat/
  knowledge/
    maintenance-guides.generated.ts         # GENERATED (Task 11)
  tools/
    tool-declarations.ts                    # MODIFY (Task 12)
    chat-tools.service.ts                   # MODIFY (Task 12)
    chat-tools.service.spec.ts              # MODIFY (Task 12)
  chat.service.ts                           # MODIFY (Task 13)
  chat.service.spec.ts                      # MODIFY (Task 13)
```

---

### Task 1: Branch / worktree setup off `feature/chatbot-persistence`

**Goal:** Get an isolated workspace that contains the chat module + the frontend base, and carry the spec + this plan into it.

- [ ] **Step 1: Confirm the chat module exists on the source branch**

Run:
```bash
git ls-tree -r --name-only feature/chatbot-persistence | grep 'backend/src/chat/chat.service.ts'
```
Expected: prints the path (the chat module is present on this branch).

- [ ] **Step 2: Create the working branch via a worktree** (preferred — keeps the current checkout untouched)

REQUIRED SUB-SKILL for this step: `superpowers:using-git-worktrees`. Create a worktree for a new branch `feature/maintenance-guides` based on `feature/chatbot-persistence`. Equivalent native command if the skill defers to git:
```bash
git worktree add -b feature/maintenance-guides ../elevator-maintenance-guides feature/chatbot-persistence
```
Expected: new worktree at `../elevator-maintenance-guides` on branch `feature/maintenance-guides`.

- [ ] **Step 3: Bring the spec + this plan onto the new branch**

The spec commit `eb1f1e8` lives on `feature/ai-chatbot`. Cherry-pick it (docs-only, no conflicts), then copy this plan in:
```bash
cd ../elevator-maintenance-guides
git cherry-pick eb1f1e8
mkdir -p docs/superpowers/plans
cp /Users/mahmoodmakhloof/Projects/elevator-ecommerce/docs/superpowers/plans/2026-06-13-elevator-maintenance-guides.md docs/superpowers/plans/
git add docs/superpowers/plans/2026-06-13-elevator-maintenance-guides.md
git commit -m "docs(guides): implementation plan for maintenance guides + chatbot KB"
```
Expected: both docs present on the new branch.

- [ ] **Step 4: Sanity-build the frontend once** (baseline green before changes)

Run:
```bash
cd frontend-client && npm install && npm run build
```
Expected: build succeeds. If it fails for unrelated reasons, note it but proceed (we only need our routes to build).

> All remaining tasks run inside the `../elevator-maintenance-guides` worktree. The reference book is read via its ABSOLUTE path (it is untracked and only exists in the original checkout): `/Users/mahmoodmakhloof/Projects/elevator-ecommerce/references/573606190-فن-التعامل-مع-أعطال-المصاعد.txt`.

---

### Task 2: Content model + helpers + vitest

**Files:**
- Create: `frontend-client/content/guides/types.ts`
- Create: `frontend-client/content/guides/index.ts`
- Create: `frontend-client/content/guides/index.test.ts`
- Create: `frontend-client/vitest.config.ts`

- [ ] **Step 1: Add vitest to frontend-client**

Run:
```bash
cd frontend-client && npm install -D vitest@^2
```
Add a `test` script to `frontend-client/package.json` `"scripts"`:
```json
"test": "vitest run",
"test:watch": "vitest"
```

- [ ] **Step 2: Create `vitest.config.ts`**

```ts
import { defineConfig } from 'vitest/config'
import path from 'node:path'

export default defineConfig({
  test: { environment: 'node', include: ['content/**/*.test.ts', 'lib/**/*.test.ts'] },
  resolve: { alias: { '@': path.resolve(__dirname, '.') } },
})
```

- [ ] **Step 3: Create `content/guides/types.ts`**

```ts
// Pure data types — NO React/Next imports. Consumed by the website AND the
// chatbot KB generator (scripts/generate-chatbot-kb.ts).

export const CATALOG_CATEGORIES = [
  'محركات', 'أبواب', 'لوحات تحكم', 'كابلات', 'قضبان', 'معدات سلامة', 'إكسسوارات',
] as const
export type CatalogCategory = (typeof CATALOG_CATEGORIES)[number]

export type GuideCategory = 'electrical' | 'mechanical' | 'foundational' | 'symptom'

export const STEP_KEYS = ['identify', 'isolate', 'cause', 'repair', 'follow_up'] as const
export type StepKey = (typeof STEP_KEYS)[number]

export const STEP_TITLES_AR: Record<StepKey, string> = {
  identify: 'تحديد العطل',
  isolate: 'حصر العطل',
  cause: 'سبب العطل',
  repair: 'إصلاح العطل',
  follow_up: 'متابعة العطل',
}

export type GuideList = { intro?: string; ordered?: boolean; items: string[] }

export type GuideStep = {
  key: StepKey
  body: string[]            // paragraphs
  list?: GuideList          // optional labeled/ordered list (أ/ب/ج)
}

export type FaqItem = { q: string; a: string }

export type MaintenanceGuide = {
  slug: string                          // Arabic, URL segment, e.g. 'الأوفرلود'
  category: GuideCategory
  titleAr: string                       // H1
  metaTitleAr: string                   // <title>
  metaDescriptionAr: string             // 150–160 chars
  keywords: string[]
  componentNameEn?: string
  summaryAr: string[]                   // intro paragraphs ("ما هو ...؟")
  symptoms: string[]                    // أعراض العطل (feeds chatbot + FAQ)
  steps: GuideStep[]                    // exactly the 5 STEP_KEYS, in order
  safetyWarnings: string[]              // rendered as callouts; ALWAYS >= 1
  relatedPartCategories: CatalogCategory[]
  relatedPartKeywords?: string[]        // search terms to surface parts
  faq: FaqItem[]
  relatedGuides?: string[]              // slugs
  updatedAt: string                     // 'YYYY-MM-DD'
}

/** Throws with a descriptive message if any guide violates an invariant. */
export function validateGuides(guides: MaintenanceGuide[]): void {
  const slugs = new Set<string>()
  for (const g of guides) {
    if (slugs.has(g.slug)) throw new Error(`duplicate slug: ${g.slug}`)
    slugs.add(g.slug)
    if (!g.slug.trim()) throw new Error(`empty slug on "${g.titleAr}"`)
    if (g.steps.length !== STEP_KEYS.length)
      throw new Error(`${g.slug}: expected ${STEP_KEYS.length} steps, got ${g.steps.length}`)
    g.steps.forEach((s, i) => {
      if (s.key !== STEP_KEYS[i]) throw new Error(`${g.slug}: step ${i} key ${s.key} != ${STEP_KEYS[i]}`)
      if (!s.body.length && !s.list) throw new Error(`${g.slug}: step ${s.key} is empty`)
    })
    if (g.safetyWarnings.length < 1) throw new Error(`${g.slug}: needs >=1 safety warning`)
    if (g.metaDescriptionAr.length < 80 || g.metaDescriptionAr.length > 180)
      throw new Error(`${g.slug}: metaDescriptionAr length ${g.metaDescriptionAr.length} out of 80–180`)
    for (const c of g.relatedPartCategories)
      if (!(CATALOG_CATEGORIES as readonly string[]).includes(c))
        throw new Error(`${g.slug}: invalid category "${c}"`)
  }
}
```

- [ ] **Step 4: Create `content/guides/index.ts`** (empty registry to start)

```ts
import { MaintenanceGuide, GuideCategory, validateGuides } from './types'

// Guides are registered here as their .data.ts files are added.
export const ALL_GUIDES: MaintenanceGuide[] = []

validateGuides(ALL_GUIDES)

export const guideBySlug = (slug: string): MaintenanceGuide | undefined =>
  ALL_GUIDES.find((g) => g.slug === slug)

export const guidesByCategory = (cat: GuideCategory): MaintenanceGuide[] =>
  ALL_GUIDES.filter((g) => g.category === cat)

export const allGuideSlugs = (): string[] => ALL_GUIDES.map((g) => g.slug)
```

- [ ] **Step 5: Write the failing test `content/guides/index.test.ts`**

```ts
import { describe, it, expect } from 'vitest'
import { ALL_GUIDES, guideBySlug, guidesByCategory } from './index'
import { validateGuides, STEP_KEYS } from './types'

describe('guides registry', () => {
  it('passes all invariants', () => {
    expect(() => validateGuides(ALL_GUIDES)).not.toThrow()
  })
  it('has unique slugs', () => {
    const slugs = ALL_GUIDES.map((g) => g.slug)
    expect(new Set(slugs).size).toBe(slugs.length)
  })
  it('every guide has the 5 steps in order', () => {
    for (const g of ALL_GUIDES) expect(g.steps.map((s) => s.key)).toEqual([...STEP_KEYS])
  })
  it('lookup helpers work', () => {
    if (ALL_GUIDES.length) {
      const first = ALL_GUIDES[0]
      expect(guideBySlug(first.slug)).toBe(first)
      expect(guidesByCategory(first.category)).toContain(first)
    }
    expect(guideBySlug('nonexistent-xyz')).toBeUndefined()
  })
})
```

- [ ] **Step 6: Run tests — expect PASS** (empty registry is valid)

Run: `cd frontend-client && npm test`
Expected: all tests pass (the registry is empty but valid; invariants will bite once guides are added with errors).

- [ ] **Step 7: Commit**

```bash
git add frontend-client/content/guides frontend-client/vitest.config.ts frontend-client/package.json frontend-client/package-lock.json
git commit -m "feat(guides): content model, registry helpers, vitest invariants"
```

---

### Task 3: First guide — الأوفرلود (worked example = the authoring template)

This is the canonical example. Every other guide is authored by copying this shape and filling it from the reference. Reference range for الأوفرلود: **lines 1169–1273**.

**Files:**
- Create: `frontend-client/content/guides/overload.data.ts`
- Modify: `frontend-client/content/guides/index.ts`

- [ ] **Step 1: Read the reference range**

Read lines 1169–1273 of the reference book (absolute path above). Mentally repair the corrupted Arabic; ignore the repeated facebook/author header lines. Understand: what the overload (الأوفرلود) is, its mechanical/electrical causes, its construction (3 main points + thermal couple + NC 95–96 + indicator lamp + manual/auto), and the 5 diagnostic steps.

- [ ] **Step 2: Create `content/guides/overload.data.ts`** — rewritten in our own words (do NOT copy sentences verbatim)

```ts
import { MaintenanceGuide } from './types'

export const overload: MaintenanceGuide = {
  slug: 'الأوفرلود',
  category: 'electrical',
  componentNameEn: 'Overload Relay',
  titleAr: 'عطل الأوفرلود في المصعد: الأسباب والتشخيص والإصلاح',
  metaTitleAr: 'عطل الأوفرلود في المصعد — دليل الصيانة | Montra',
  metaDescriptionAr:
    'دليل عملي لفنّي المصاعد: إزاي تشخّص عطل الأوفرلود (Overload)، أسبابه الكهربائية والميكانيكية، خطوات الإصلاح الآمنة، ومتى تستبدله — مع قطع الغيار المناسبة.',
  keywords: ['الأوفرلود', 'overload', 'حماية المحرك', 'أمبير عالي', 'المصعد بيفصل', 'أوفر لود المصعد'],
  summaryAr: [
    'الأوفرلود (Over Load) هو وسيلة الحماية الأساسية لمحرك المصعد من الاحتراق نتيجة ارتفاع الأمبير المسحوب عن المعدل الطبيعي. بيعتمد في عمله على التمدد الحراري للمعادن.',
    'لما يرتفع تيار المحرك فوق الحد المضبوط، يسخن المزدوج الحراري جوّا الأوفرلود ويحرّك ميكانزم دقيق يفصل نقاط التلامس الداخلية، فيفصل المحرك ويحميه.',
  ],
  symptoms: [
    'المصعد بيفصل بعد شوية تشغيل والمحرك بيسخن',
    'لمبة بيان الأوفرلود بتنوّر (أمبير عالي)',
    'المصعد مابيشتغلش خالص ودائرة الاستوبات مفصولة عند الأوفرلود',
  ],
  steps: [
    { key: 'identify', body: [
      'العطل كهربائي: فصل في إحدى دوائر الاستوبات. راجع نقاط بيان توصيل الاستوبات في كارتة التشغيل لتحديد إن الفصل عند الأوفرلود.',
    ] },
    { key: 'isolate', body: [
      'بمراجعة لوحة التحكم وتتبّع مصدر الجهد الخارج من البريدج بالأفوميتر على نقاط الاستوبات المتتالية، يتحصر العطل في نقطة الأوفرلود (نقطة Nc 95–96 مفصولة).',
    ] },
    { key: 'cause', list: { intro: 'سبب الفصل عادةً واحد من اتنين:', ordered: false, items: [
      'حِمل زائد على الماكينة بيسحب تيار عالي (سبب خارجي عن الأوفرلود نفسه).',
      'تلف في مكوّنات الأوفرلود نفسه (المزدوج الحراري أو نقاط التلامس).',
    ] } },
    { key: 'repair', body: [
      'أ — تأكّد من الأمبير المسحوب فعلياً على فازات توصيل المحرك ببنسة الأمبير، وراجع الحركة الميكانيكية للفرامل (لازم أذرعها تبتعد عن أي تلامس بطنبورة الفرامل أثناء التشغيل)، وحرّك حدافة الماكينة يدوياً في الاتجاهين بعد فتح الفرامل للتأكد من سلامة الدوران.',
      'ب — لو الأوفرلود تالف، استبدله بنوع مطابق مع ضبط الأمبير على القيمة المناسبة لتيار المحرك والسرعة المطلوبة.',
    ] },
    { key: 'follow_up', body: [
      'شغّل المصعد لمدة كافية ولعدد مرات متتالية ومتقطعة، وراقب درجة حرارة المحرك والأمبير، للتأكد إن سبب العطل زال وإن الإصلاح سليم وآمن.',
    ] },
  ],
  safetyWarnings: [
    'افصل مصدر الكهرباء الرئيسي قبل أي فك أو توصيل في لوحة التحكم. جهد المصعد قاتل.',
    'في لوحات ستار/دلتا التيار بيتقسم على كونتاكتورين — راعِ ده عند اختيار وقياس أمبير الأوفرلود.',
    'ممنوع تجاوز (تكويس) الأوفرلود لتشغيل المصعد؛ ده بيلغي حماية المحرك ويسبب احتراقه أو خطر على الأرواح.',
  ],
  relatedPartCategories: ['لوحات تحكم', 'محركات'],
  relatedPartKeywords: ['أوفرلود', 'overload', 'حماية حرارية'],
  faq: [
    { q: 'ليه المصعد بيفصل على الأوفرلود بعد دقايق من التشغيل؟', a: 'غالباً بسبب حِمل زائد على الماكينة بيرفع الأمبير، أو ضبط أمبير الأوفرلود أقل من اللازم، أو بداية تلف في مكوّناته. قِس الأمبير الفعلي الأول قبل ما تستبدله.' },
    { q: 'أقدر أكوّس الأوفرلود عشان المصعد يشتغل؟', a: 'لأ نهائياً. تجاوز الأوفرلود بيلغي حماية المحرك وبيعرّضه للاحتراق ويمثّل خطر سلامة مباشر. لازم تعالج السبب.' },
  ],
  relatedGuides: ['الكونتاكتور', 'محرك-المصعد'],
  updatedAt: '2026-06-13',
}
```

- [ ] **Step 3: Register it in `index.ts`**

Change the import block + array in `content/guides/index.ts`:
```ts
import { MaintenanceGuide, GuideCategory, validateGuides } from './types'
import { overload } from './overload.data'

export const ALL_GUIDES: MaintenanceGuide[] = [overload]
```
(Leave the rest of `index.ts` unchanged.)

- [ ] **Step 4: Run tests — expect PASS**

Run: `cd frontend-client && npm test`
Expected: PASS. If `validateGuides` throws, fix the data to satisfy the invariant it names.

- [ ] **Step 5: Commit**

```bash
git add frontend-client/content/guides/overload.data.ts frontend-client/content/guides/index.ts
git commit -m "feat(guides): الأوفرلود guide (authoring template)"
```

---

### Task 4: Presentational sub-components (steps, safety, faq)

**Files:**
- Create: `frontend-client/components/guides/GuideSteps.tsx`
- Create: `frontend-client/components/guides/SafetyCallout.tsx`
- Create: `frontend-client/components/guides/GuideFaq.tsx`

All are **server components** (no `"use client"`). Style with Tailwind + existing tokens; match the calm "Premium Industrial" look.

- [ ] **Step 1: `SafetyCallout.tsx`**

```tsx
import { AlertTriangle } from 'lucide-react'

export function SafetyCallout({ warnings }: { warnings: string[] }) {
  if (!warnings.length) return null
  return (
    <aside dir="rtl" className="my-8 rounded-xl border border-amber-300/60 bg-amber-50 p-5 dark:border-amber-500/30 dark:bg-amber-950/30">
      <div className="mb-3 flex items-center gap-2 font-bold text-amber-800 dark:text-amber-300">
        <AlertTriangle className="h-5 w-5" />
        تنبيهات أمان
      </div>
      <ul className="list-disc space-y-2 pr-5 text-sm leading-7 text-amber-900 dark:text-amber-100">
        {warnings.map((w, i) => <li key={i}>{w}</li>)}
      </ul>
    </aside>
  )
}
```

- [ ] **Step 2: `GuideSteps.tsx`**

```tsx
import type { GuideStep } from '@/content/guides/types'
import { STEP_TITLES_AR } from '@/content/guides/types'

export function GuideSteps({ steps }: { steps: GuideStep[] }) {
  return (
    <ol dir="rtl" className="space-y-6">
      {steps.map((step, i) => (
        <li key={step.key} className="rounded-xl border border-border bg-card p-5">
          <h3 className="mb-3 flex items-center gap-3 text-lg font-bold">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary">
              {i + 1}
            </span>
            {STEP_TITLES_AR[step.key]}
          </h3>
          {step.body?.map((p, j) => (
            <p key={j} className="mb-2 leading-8 text-muted-foreground">{p}</p>
          ))}
          {step.list && (
            <>
              {step.list.intro && <p className="mb-2 leading-8 text-muted-foreground">{step.list.intro}</p>}
              {step.list.ordered ? (
                <ol className="list-decimal space-y-1 pr-6 leading-8 text-muted-foreground">
                  {step.list.items.map((it, k) => <li key={k}>{it}</li>)}
                </ol>
              ) : (
                <ul className="list-disc space-y-1 pr-6 leading-8 text-muted-foreground">
                  {step.list.items.map((it, k) => <li key={k}>{it}</li>)}
                </ul>
              )}
            </>
          )}
        </li>
      ))}
    </ol>
  )
}
```

- [ ] **Step 3: `GuideFaq.tsx`**

```tsx
import type { FaqItem } from '@/content/guides/types'

export function GuideFaq({ faq }: { faq: FaqItem[] }) {
  if (!faq.length) return null
  return (
    <section dir="rtl" className="mt-10">
      <h2 className="mb-4 text-xl font-bold">أسئلة شائعة</h2>
      <div className="space-y-3">
        {faq.map((f, i) => (
          <details key={i} className="rounded-lg border border-border bg-card p-4">
            <summary className="cursor-pointer font-semibold">{f.q}</summary>
            <p className="mt-2 leading-8 text-muted-foreground">{f.a}</p>
          </details>
        ))}
      </div>
    </section>
  )
}
```

- [ ] **Step 4: Typecheck**

Run: `cd frontend-client && npx tsc --noEmit`
Expected: no errors in the three new files. (If `@/content/...` alias errors, confirm `tsconfig.json` has the `@/*` path — it does, used everywhere.)

- [ ] **Step 5: Commit**

```bash
git add frontend-client/components/guides
git commit -m "feat(guides): step list, safety callout, faq components"
```

---

### Task 5: RelatedParts (server component, fetches catalog)

Surfaces matching catalog parts to convert readers into buyers. Uses the public endpoint `GET /client/items?search=&limit=` via the existing `fetchFromApi` helper. Response shape (verified): `{ items: { id; name; nameAr?; category?: { nameAr }; images: string[]; finalPrice: number; stockAvailability: { totalStock: number; isAvailable: boolean } }[]; total; page; limit }`.

**Files:**
- Create: `frontend-client/components/guides/RelatedParts.tsx`

- [ ] **Step 1: Create `RelatedParts.tsx`**

```tsx
import Link from 'next/link'
import { fetchFromApi } from '@/lib/api/server'

type ClientItem = {
  id: string
  name: string
  nameAr?: string | null
  category?: { nameAr?: string | null } | null
  images?: string[]
  finalPrice: number
  stockAvailability?: { totalStock: number; isAvailable: boolean }
}
type ClientItemsResponse = { items: ClientItem[]; total: number }

export async function RelatedParts({ keywords }: { keywords: string[] }) {
  if (!keywords.length) return null
  let items: ClientItem[] = []
  try {
    // Try keywords in order; stop at the first that returns results.
    for (const kw of keywords) {
      const res = await fetchFromApi<ClientItemsResponse>(
        `/client/items?search=${encodeURIComponent(kw)}&limit=4`,
        undefined,
        { revalidate: 600 },
      )
      if (res?.items?.length) { items = res.items.slice(0, 4); break }
    }
  } catch {
    return null // catalog unavailable — never break the article
  }
  if (!items.length) return null

  return (
    <section dir="rtl" className="mt-10 rounded-xl border border-border bg-muted/30 p-5">
      <h2 className="mb-4 text-xl font-bold">قطع الغيار اللازمة لهذا الإصلاح</h2>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {items.map((it) => (
          <Link key={it.id} href={`/items/${it.id}`} className="group rounded-lg border border-border bg-card p-3 transition hover:border-primary">
            {it.images?.[0] && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={it.images[0]} alt={it.nameAr ?? it.name} className="mb-2 h-24 w-full rounded object-cover" />
            )}
            <div className="line-clamp-2 text-sm font-semibold">{it.nameAr ?? it.name}</div>
            <div className="mt-1 text-sm text-primary">{it.finalPrice > 0 ? `${it.finalPrice} ج.م` : '—'}</div>
          </Link>
        ))}
      </div>
      <Link href="/items" className="mt-4 inline-block text-sm font-semibold text-primary hover:underline">
        تصفّح كل قطع الغيار ←
      </Link>
    </section>
  )
}
```

- [ ] **Step 2: Typecheck**

Run: `cd frontend-client && npx tsc --noEmit`
Expected: no errors.

> Note: `RelatedParts` is async and does network I/O. When rendered inside a statically-generated guide page it runs at build/ISR time with `revalidate: 600`. If the API base isn't reachable during build, the try/catch returns null and the page still builds.

- [ ] **Step 3: Commit**

```bash
git add frontend-client/components/guides/RelatedParts.tsx
git commit -m "feat(guides): related catalog parts section"
```

---

### Task 6: GuideJsonLd (structured data)

Emits `TechArticle` + `HowTo` (repair steps) + `FAQPage` + `BreadcrumbList` as a single `@graph` script. This is what produces Google rich results.

**Files:**
- Create: `frontend-client/components/guides/GuideJsonLd.tsx`

- [ ] **Step 1: Create `GuideJsonLd.tsx`**

```tsx
import type { MaintenanceGuide } from '@/content/guides/types'
import { STEP_TITLES_AR } from '@/content/guides/types'

const SITE = 'https://montralift.com'
const HUB_PATH = '/دليل-صيانة-المصاعد'

export function GuideJsonLd({ guide }: { guide: MaintenanceGuide }) {
  const url = `${SITE}${HUB_PATH}/${encodeURIComponent(guide.slug)}`
  const graph: Record<string, unknown>[] = [
    {
      '@type': 'TechArticle',
      headline: guide.titleAr,
      description: guide.metaDescriptionAr,
      inLanguage: 'ar',
      dateModified: guide.updatedAt,
      author: { '@type': 'Organization', name: 'Montra' },
      publisher: { '@type': 'Organization', name: 'Montra', url: SITE },
      mainEntityOfPage: url,
      keywords: guide.keywords.join(', '),
    },
    {
      '@type': 'HowTo',
      name: `إصلاح ${guide.titleAr}`,
      inLanguage: 'ar',
      step: guide.steps.map((s, i) => ({
        '@type': 'HowToStep',
        position: i + 1,
        name: STEP_TITLES_AR[s.key],
        text: [...(s.body ?? []), ...(s.list?.items ?? [])].join(' '),
      })),
    },
    {
      '@type': 'FAQPage',
      mainEntity: guide.faq.map((f) => ({
        '@type': 'Question',
        name: f.q,
        acceptedAnswer: { '@type': 'Answer', text: f.a },
      })),
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'الرئيسية', item: SITE },
        { '@type': 'ListItem', position: 2, name: 'دليل صيانة المصاعد', item: `${SITE}${HUB_PATH}` },
        { '@type': 'ListItem', position: 3, name: guide.titleAr, item: url },
      ],
    },
  ]
  const json = { '@context': 'https://schema.org', '@graph': graph }
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(json) }} />
}
```

- [ ] **Step 2: Typecheck**

Run: `cd frontend-client && npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add frontend-client/components/guides/GuideJsonLd.tsx
git commit -m "feat(guides): JSON-LD (TechArticle, HowTo, FAQ, Breadcrumb)"
```

---

### Task 7: GuideArticle + the `[slug]` route

**Files:**
- Create: `frontend-client/components/guides/GuideArticle.tsx`
- Create: `frontend-client/app/دليل-صيانة-المصاعد/[slug]/page.tsx`

- [ ] **Step 1: Create `GuideArticle.tsx`** (composes everything)

```tsx
import Link from 'next/link'
import type { MaintenanceGuide } from '@/content/guides/types'
import { guideBySlug } from '@/content/guides'
import { GuideSteps } from './GuideSteps'
import { SafetyCallout } from './SafetyCallout'
import { GuideFaq } from './GuideFaq'
import { RelatedParts } from './RelatedParts'
import { GuideJsonLd } from './GuideJsonLd'

export function GuideArticle({ guide }: { guide: MaintenanceGuide }) {
  const related = (guide.relatedGuides ?? []).map(guideBySlug).filter(Boolean) as MaintenanceGuide[]
  return (
    <article dir="rtl" className="mx-auto max-w-3xl px-4 py-10">
      <GuideJsonLd guide={guide} />
      <nav className="mb-4 text-sm text-muted-foreground">
        <Link href="/" className="hover:underline">الرئيسية</Link>
        {' / '}
        <Link href="/دليل-صيانة-المصاعد" className="hover:underline">دليل صيانة المصاعد</Link>
      </nav>

      <h1 className="mb-4 text-2xl font-extrabold leading-relaxed md:text-3xl">{guide.titleAr}</h1>
      {guide.summaryAr.map((p, i) => (
        <p key={i} className="mb-3 leading-8 text-muted-foreground">{p}</p>
      ))}

      <section className="mt-8">
        <h2 className="mb-3 text-xl font-bold">أعراض العطل</h2>
        <ul className="list-disc space-y-1 pr-6 leading-8 text-muted-foreground">
          {guide.symptoms.map((s, i) => <li key={i}>{s}</li>)}
        </ul>
      </section>

      <SafetyCallout warnings={guide.safetyWarnings} />

      <section className="mt-8">
        <h2 className="mb-4 text-xl font-bold">خطوات التشخيص والإصلاح</h2>
        <GuideSteps steps={guide.steps} />
      </section>

      <RelatedParts keywords={guide.relatedPartKeywords ?? guide.keywords} />
      <GuideFaq faq={guide.faq} />

      {related.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-3 text-xl font-bold">أدلّة مرتبطة</h2>
          <ul className="space-y-1">
            {related.map((g) => (
              <li key={g.slug}>
                <Link href={`/دليل-صيانة-المصاعد/${encodeURIComponent(g.slug)}`} className="text-primary hover:underline">
                  {g.titleAr}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  )
}
```

- [ ] **Step 2: Create the route `app/دليل-صيانة-المصاعد/[slug]/page.tsx`**

```tsx
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { allGuideSlugs, guideBySlug } from '@/content/guides'
import { GuideArticle } from '@/components/guides/GuideArticle'

export function generateStaticParams() {
  return allGuideSlugs().map((slug) => ({ slug }))
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const guide = guideBySlug(decodeURIComponent(slug))
  if (!guide) return {}
  const url = `https://montralift.com/دليل-صيانة-المصاعد/${encodeURIComponent(guide.slug)}`
  return {
    title: guide.metaTitleAr,
    description: guide.metaDescriptionAr,
    keywords: guide.keywords,
    alternates: { canonical: url },
    openGraph: {
      title: guide.metaTitleAr,
      description: guide.metaDescriptionAr,
      url,
      type: 'article',
      locale: 'ar_EG',
      siteName: 'Montra',
    },
    twitter: { card: 'summary_large_image', title: guide.metaTitleAr, description: guide.metaDescriptionAr },
  }
}

export default async function GuidePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const guide = guideBySlug(decodeURIComponent(slug))
  if (!guide) notFound()
  return <GuideArticle guide={guide} />
}
```

> Next 16 note: `params` is a Promise in App Router server pages — always `await` it (as above). `generateStaticParams` returns the raw (decoded) Arabic slug; Next handles URL-encoding.

- [ ] **Step 3: Build and verify the route generates**

Run: `cd frontend-client && npm run build`
Expected: build succeeds and the output lists the guide route being statically generated (one path for `الأوفرلود`). If the build can't reach the catalog API for `RelatedParts`, it still succeeds (try/catch → null).

- [ ] **Step 4: Commit**

```bash
git add frontend-client/components/guides/GuideArticle.tsx "frontend-client/app/دليل-صيانة-المصاعد"
git commit -m "feat(guides): GuideArticle + [slug] route with metadata/OG"
```

---

### Task 8: Hub page + GuideHubGrid

**Files:**
- Create: `frontend-client/components/guides/GuideHubGrid.tsx`
- Create: `frontend-client/app/دليل-صيانة-المصاعد/page.tsx`

- [ ] **Step 1: Create `GuideHubGrid.tsx`**

```tsx
import Link from 'next/link'
import type { MaintenanceGuide, GuideCategory } from '@/content/guides/types'

const GROUP_TITLES: Partial<Record<GuideCategory, string>> = {
  electrical: 'الأعطال الكهربائية',
  mechanical: 'الأعطال الميكانيكية',
  foundational: 'أساسيات',
  symptom: 'حسب العَرَض',
}

export function GuideHubGrid({ guides }: { guides: MaintenanceGuide[] }) {
  const order: GuideCategory[] = ['symptom', 'electrical', 'mechanical', 'foundational']
  return (
    <div dir="rtl" className="space-y-10">
      {order.map((cat) => {
        const list = guides.filter((g) => g.category === cat)
        if (!list.length) return null
        return (
          <section key={cat}>
            <h2 className="mb-4 text-xl font-bold">{GROUP_TITLES[cat]}</h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {list.map((g) => (
                <Link key={g.slug} href={`/دليل-صيانة-المصاعد/${encodeURIComponent(g.slug)}`}
                  className="rounded-xl border border-border bg-card p-4 transition hover:border-primary">
                  <div className="font-bold">{g.titleAr}</div>
                  <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{g.metaDescriptionAr}</p>
                </Link>
              ))}
            </div>
          </section>
        )
      })}
    </div>
  )
}
```

- [ ] **Step 2: Create the hub `app/دليل-صيانة-المصاعد/page.tsx`**

```tsx
import type { Metadata } from 'next'
import { ALL_GUIDES } from '@/content/guides'
import { GuideHubGrid } from '@/components/guides/GuideHubGrid'

export const metadata: Metadata = {
  title: 'دليل صيانة المصاعد — تشخيص وإصلاح الأعطال | Montra',
  description:
    'دليل عملي شامل لفنّي المصاعد: تشخيص وإصلاح أعطال المصاعد الكهربائية والميكانيكية خطوة بخطوة، مع تحذيرات الأمان وقطع الغيار المناسبة من Montra.',
  alternates: { canonical: 'https://montralift.com/دليل-صيانة-المصاعد' },
}

export default function GuidesHubPage() {
  return (
    <main dir="rtl" className="mx-auto max-w-5xl px-4 py-10">
      <h1 className="mb-3 text-2xl font-extrabold md:text-3xl">دليل صيانة المصاعد</h1>
      <p className="mb-8 max-w-2xl leading-8 text-muted-foreground">
        مرجع عملي لفنّيي ومهندسي صيانة المصاعد. كل عطل متشرح بطريقة منظّمة: تحديد العطل، حصره، سببه،
        إصلاحه، ومتابعته — مع تنبيهات الأمان وقطع الغيار اللازمة.
      </p>
      <GuideHubGrid guides={ALL_GUIDES} />
    </main>
  )
}
```

- [ ] **Step 3: Build**

Run: `cd frontend-client && npm run build`
Expected: hub route builds; visiting `/دليل-صيانة-المصاعد` lists الأوفرلود under "الأعطال الكهربائية".

- [ ] **Step 4: Commit**

```bash
git add frontend-client/components/guides/GuideHubGrid.tsx "frontend-client/app/دليل-صيانة-المصاعد/page.tsx"
git commit -m "feat(guides): hub page + category grid"
```

---

### Task 9: sitemap.ts + robots.ts

**Files:**
- Create: `frontend-client/app/sitemap.ts`
- Create: `frontend-client/app/robots.ts`

- [ ] **Step 1: Create `app/sitemap.ts`**

```ts
import type { MetadataRoute } from 'next'
import { ALL_GUIDES } from '@/content/guides'

const SITE = 'https://montralift.com'

export default function sitemap(): MetadataRoute.Sitemap {
  const staticPaths = ['', '/items', '/about', '/how-it-works', '/warranty', '/دليل-صيانة-المصاعد']
  const staticEntries = staticPaths.map((p) => ({ url: `${SITE}${p}`, changeFrequency: 'weekly' as const, priority: p === '' ? 1 : 0.7 }))
  const guideEntries = ALL_GUIDES.map((g) => ({
    url: `${SITE}/دليل-صيانة-المصاعد/${encodeURIComponent(g.slug)}`,
    lastModified: g.updatedAt,
    changeFrequency: 'monthly' as const,
    priority: 0.8,
  }))
  return [...staticEntries, ...guideEntries]
}
```

- [ ] **Step 2: Create `app/robots.ts`**

```ts
import type { MetadataRoute } from 'next'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/api/', '/admin', '/checkout', '/cart', '/profile', '/wallet'] },
    sitemap: 'https://montralift.com/sitemap.xml',
  }
}
```

- [ ] **Step 3: Build + verify**

Run: `cd frontend-client && npm run build`
Then confirm the generated sitemap includes a guide URL:
```bash
grep -c "دليل-صيانة-المصاعد" .next/server/app/sitemap.xml.body 2>/dev/null || echo "check build output route /sitemap.xml"
```
Expected: build succeeds; `/sitemap.xml` and `/robots.txt` are listed as generated routes.

- [ ] **Step 4: Commit**

```bash
git add frontend-client/app/sitemap.ts frontend-client/app/robots.ts
git commit -m "feat(seo): dynamic sitemap (incl. guides) + robots"
```

---

### Task 10: Second worked guide — الكونتاكتور (validate template reuse)

Proves the system works end-to-end for a second component before bulk authoring. Reference range: **lines 1010–1158**.

**Files:**
- Create: `frontend-client/content/guides/contactor.data.ts`
- Modify: `frontend-client/content/guides/index.ts`

- [ ] **Step 1: Read reference lines 1010–1158** and understand the contactor (الكونتاكتور): iron core (E-shape + coil/بوبينة), power contact points, auxiliary NO/NC points; the 4 purchase specs; ohm-meter testing (OL = burnt coil); the 5 steps and causes (damaged aux points, power-point collapse/sticking, weak coil, broken release spring).

- [ ] **Step 2: Author `contactor.data.ts`** following the Task 3 template exactly. Fill every field in our own words. Use:
  - `slug: 'الكونتاكتور'`, `category: 'electrical'`, `componentNameEn: 'Contactor'`
  - `relatedPartCategories: ['لوحات تحكم']`, `relatedPartKeywords: ['كونتاكتور', 'contactor', 'بوبينة']`
  - exactly 5 steps (identify→isolate→cause→repair→follow_up), ≥1 safety warning (mains-off; never bridge stuck power points), ≥2 FAQ.
  - `metaDescriptionAr` length 80–180 chars.

- [ ] **Step 3: Register in `index.ts`**

```ts
import { overload } from './overload.data'
import { contactor } from './contactor.data'

export const ALL_GUIDES: MaintenanceGuide[] = [overload, contactor]
```

- [ ] **Step 4: Test + build**

Run: `cd frontend-client && npm test && npm run build`
Expected: invariants pass; both guide routes generate; hub shows two electrical guides.

- [ ] **Step 5: Commit**

```bash
git add frontend-client/content/guides/contactor.data.ts frontend-client/content/guides/index.ts
git commit -m "feat(guides): الكونتاكتور guide"
```

---

### Task 11: Chatbot KB generation script

Derives a condensed KB string + a lookup array from the guides and writes `backend/src/chat/knowledge/maintenance-guides.generated.ts`. The script is pure Node (`tsx`/`ts-node`) and imports the guides by RELATIVE path (they are pure data, no `@/` aliases).

**Files:**
- Create: `scripts/generate-chatbot-kb.ts`
- Generated: `backend/src/chat/knowledge/maintenance-guides.generated.ts`

- [ ] **Step 1: Create `scripts/generate-chatbot-kb.ts`**

```ts
// Run: npx tsx scripts/generate-chatbot-kb.ts   (from repo root of the worktree)
import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { ALL_GUIDES } from '../frontend-client/content/guides/index'
import { validateGuides, STEP_TITLES_AR } from '../frontend-client/content/guides/types'

validateGuides(ALL_GUIDES)

const HUB = '/دليل-صيانة-المصاعد'

const lookup = ALL_GUIDES.filter((g) => g.category !== 'symptom').map((g) => ({
  slug: g.slug,
  titleAr: g.titleAr,
  url: `${HUB}/${g.slug}`,
  symptoms: g.symptoms,
  causeSummary: g.steps.find((s) => s.key === 'cause')
    ? [...(g.steps.find((s) => s.key === 'cause')!.body ?? []), ...(g.steps.find((s) => s.key === 'cause')!.list?.items ?? [])].join(' ')
    : '',
  repairSummary: g.steps.find((s) => s.key === 'repair')
    ? [...(g.steps.find((s) => s.key === 'repair')!.body ?? []), ...(g.steps.find((s) => s.key === 'repair')!.list?.items ?? [])].join(' ')
    : '',
  safety: g.safetyWarnings,
  partCategories: g.relatedPartCategories,
  partKeywords: g.relatedPartKeywords ?? [],
}))

// Condensed prompt block: one line per guide mapping symptoms → component + link.
const kbLines = lookup
  .map((g) => `- ${g.titleAr} (${g.slug}): الأعراض — ${g.symptoms.join(' / ')}. الفئات: ${g.partCategories.join('، ')}. الدليل: ${g.url}`)
  .join('\n')

const kb = `أدلّة صيانة المصاعد (لتشخيص الأعطال واقتراح خطوات الإصلاح وقطع الغيار):\n${kbLines}`

const header = `// AUTO-GENERATED by scripts/generate-chatbot-kb.ts — DO NOT EDIT BY HAND.\n// Source of truth: frontend-client/content/guides/*.data.ts\n`

const body = `${header}
export interface MaintenanceGuideEntry {
  slug: string; titleAr: string; url: string;
  symptoms: string[]; causeSummary: string; repairSummary: string;
  safety: string[]; partCategories: string[]; partKeywords: string[];
}

export const MAINTENANCE_GUIDES: MaintenanceGuideEntry[] = ${JSON.stringify(lookup, null, 2)};

export const MAINTENANCE_GUIDES_KB = ${JSON.stringify(kb)};
`

writeFileSync(resolve(__dirname, '../backend/src/chat/knowledge/maintenance-guides.generated.ts'), body, 'utf8')
console.log(`generated ${lookup.length} maintenance guides → backend KB`)
```

- [ ] **Step 2: Ensure `tsx` is available, then run the generator**

Run (from the worktree root):
```bash
npx tsx scripts/generate-chatbot-kb.ts
```
Expected: prints `generated 2 maintenance guides → backend KB` and creates `backend/src/chat/knowledge/maintenance-guides.generated.ts`.
(If `tsx` isn't installed, it's fetched by `npx`; alternatively `cd backend && npx ts-node ../scripts/generate-chatbot-kb.ts`.)

- [ ] **Step 3: Add an npm script** to root `package.json` (or `backend/package.json` if no root scripts block) so regeneration is one command:
```json
"scripts": { "gen:chatbot-kb": "tsx scripts/generate-chatbot-kb.ts" }
```

- [ ] **Step 4: Commit** (commit the generated file too — it's an artifact the backend imports)

```bash
git add scripts/generate-chatbot-kb.ts backend/src/chat/knowledge/maintenance-guides.generated.ts package.json
git commit -m "feat(chat): generate condensed maintenance KB from guides"
```

---

### Task 12: Backend `get_maintenance_guide` tool (TDD)

**Files:**
- Modify: `backend/src/chat/tools/chat-tools.service.ts`
- Modify: `backend/src/chat/tools/tool-declarations.ts`
- Modify: `backend/src/chat/tools/chat-tools.service.spec.ts`

- [ ] **Step 1: Write the failing test** — append to `chat-tools.service.spec.ts`

```ts
describe('getMaintenanceGuide', () => {
  it('returns full guide entry by slug', () => {
    const service = new ChatToolsService({} as any, {} as any)
    const res = service.getMaintenanceGuide({ slug: 'الأوفرلود' })
    expect(res).toBeTruthy()
    expect(res?.titleAr).toContain('الأوفرلود')
    expect(res?.symptoms.length).toBeGreaterThan(0)
    expect(res?.safety.length).toBeGreaterThan(0)
  })
  it('returns null for unknown slug', () => {
    const service = new ChatToolsService({} as any, {} as any)
    expect(service.getMaintenanceGuide({ slug: 'لا-يوجد' })).toBeNull()
  })
})
```

- [ ] **Step 2: Run it — expect FAIL**

Run: `cd backend && npx jest chat-tools.service.spec --silent`
Expected: FAIL — `getMaintenanceGuide` is not a function.

- [ ] **Step 3: Implement** — in `chat-tools.service.ts` add the import at top and the method on the class

```ts
import { MAINTENANCE_GUIDES, MaintenanceGuideEntry } from '../knowledge/maintenance-guides.generated';
```
```ts
  getMaintenanceGuide(args: { slug: string }): MaintenanceGuideEntry | null {
    return MAINTENANCE_GUIDES.find((g) => g.slug === args.slug) ?? null;
  }
```

- [ ] **Step 4: Register the tool** — in `tool-declarations.ts` add to `TOOL_DECLARATIONS`

```ts
  {
    name: 'get_maintenance_guide',
    description:
      'هات خطوات تشخيص وإصلاح عطل في مكوّن مصعد معيّن (مثل الأوفرلود، الكونتاكتور). استخدمها لما الفني يسأل عن إصلاح عطل، عشان تجيب الأعراض والسبب وخطوات الإصلاح وتحذيرات الأمان. الـ slug بيكون اسم المكوّن بالعربي.',
    parameters: {
      type: 'object',
      properties: { slug: { type: 'string', description: 'اسم المكوّن/العطل بالعربي، مثل: الأوفرلود' } },
      required: ['slug'],
    },
  },
```
and a case in `executeTool`:
```ts
    case 'get_maintenance_guide':
      return tools.getMaintenanceGuide(args);
```

- [ ] **Step 5: Run tests — expect PASS**

Run: `cd backend && npx jest chat-tools.service.spec tool-declarations.spec --silent`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add backend/src/chat/tools
git commit -m "feat(chat): get_maintenance_guide tool"
```

---

### Task 13: Inject maintenance KB + safety mandate into the system prompt (TDD)

**Files:**
- Modify: `backend/src/chat/chat.service.ts`
- Modify: `backend/src/chat/chat.service.spec.ts`

- [ ] **Step 1: Write the failing test** — add to `chat.service.spec.ts`. The simplest stable assertion is on the exported prompt. Export the prompt constant for testability:

In `chat.service.ts`, change `const SYSTEM_PROMPT = ` to `export const SYSTEM_PROMPT = ` (so the test can import it).

Add test:
```ts
import { SYSTEM_PROMPT } from './chat.service'
import { MAINTENANCE_GUIDES_KB } from './knowledge/maintenance-guides.generated'

describe('SYSTEM_PROMPT', () => {
  it('includes the maintenance guides KB', () => {
    expect(SYSTEM_PROMPT).toContain(MAINTENANCE_GUIDES_KB)
  })
  it('mandates a safety warning with repair steps', () => {
    expect(SYSTEM_PROMPT).toMatch(/تحذير.*أمان|الأمان/)
  })
})
```

- [ ] **Step 2: Run it — expect FAIL**

Run: `cd backend && npx jest chat.service.spec --silent`
Expected: FAIL — prompt doesn't contain the KB yet.

- [ ] **Step 3: Implement** — in `chat.service.ts`:

Add import:
```ts
import { MAINTENANCE_GUIDES_KB } from './knowledge/maintenance-guides.generated';
```
Extend the system prompt. Append these bullet lines before the closing of the instruction list, and append the KB block after `ELEVATOR_FAULTS_KB`:
```ts
const SYSTEM_PROMPT_INSTRUCTIONS_EXTRA = `
- لو الفني وصف عطل صيانة، شخّصه: استخدم أداة get_maintenance_guide لجلب خطوات التشخيص والإصلاح، واعرضها مرتّبة.
- أي رد فيه خطوات إصلاح لازم يتضمّن تحذير أمان واضح (افصل الكهرباء، خطر الجهد العالي، وللأعطال الخطيرة زي الباراشوت أو الوايرات انصح بفني مختص).
- بعد التشخيص، رشّح قطع الغيار المناسبة من الكتالوج بأداة search_parts، واعرض رابط صفحة الدليل الكامل.`
```
Then build the final prompt:
```ts
export const SYSTEM_PROMPT = `أنت مساعد ذكي لمتجر قطع غيار مصاعد (Montra). مهمتك:
- تفهم العطل اللي العميل بيوصفه وترشّح قطع غيار مناسبة من الكتالوج بتاعنا.
- ترد بالعربي المصري بشكل ودود ومختصر.
- ماترشّحش أي قطعة إلا اللي ترجع فعلاً من أداة search_parts أو get_part_details. ممنوع تخترع قطع أو أسعار.
- لما العميل يطلب يضيف قطعة للسلة، استخدم أداة add_to_cart.
- لو مش لاقي قطعة مناسبة، قول كده بوضوح واقترح إنه يكلّم الدعم.
- لو العميل رفع صورة قطعة، اوصفها (نوع، ماركة، شكل مميز) واستخدم search_parts بالوصف عشان تلاقي الأقرب في الكتالوج.
- خليك في مجال قطع غيار وصيانة المصاعد فقط.${SYSTEM_PROMPT_INSTRUCTIONS_EXTRA}

${ELEVATOR_FAULTS_KB}

${MAINTENANCE_GUIDES_KB}`;
```

- [ ] **Step 4: Run tests — expect PASS**

Run: `cd backend && npx jest chat.service.spec --silent`
Expected: PASS.

- [ ] **Step 5: Full chat suite regression**

Run: `cd backend && npx jest src/chat --silent`
Expected: all chat specs pass.

- [ ] **Step 6: Commit**

```bash
git add backend/src/chat/chat.service.ts backend/src/chat/chat.service.spec.ts
git commit -m "feat(chat): inject maintenance KB + safety mandate into system prompt"
```

---

### Task 14: Author the remaining component guides (bulk content)

Author one `*.data.ts` per remaining component, each following the **Task 3 template** exactly (5 steps in order, ≥1 safety warning, ≥2 FAQ, `metaDescriptionAr` 80–180 chars, `relatedPartCategories` ⊆ the 7 catalog categories, content rewritten in our own words — never copy reference sentences). Register each in `index.ts` and keep `npm test` green.

> **Parallelization:** these 16 guides are independent. A subagent (or workflow agent) can own one guide: it reads its reference line-range, authors the file, and registers it. Merge conflicts only touch `index.ts` (the import + array line) — resolve by keeping all imports/entries.

**Authoring table** (file name → slug → category → reference lines → catalog categories → part keywords):

| file | slug | category | ref lines | relatedPartCategories | partKeywords |
|---|---|---|---|---|---|
| `control-card.data.ts` | `كارتة-التشغيل` | electrical | 451–577 | لوحات تحكم | كارتة, لوحة تحكم, control card |
| `bridge.data.ts` | `البريدج` | electrical | 588–653 | لوحات تحكم | بريدج, مقوم, bridge, d/iode |
| `transformer.data.ts` | `المحول` | electrical | 663–734 | لوحات تحكم | محول, transformer |
| `breaker.data.ts` | `قاطع-التيار` | electrical | 745–814 | لوحات تحكم, معدات سلامة | قاطع, breaker, مفتاح |
| `phase-sequence.data.ts` | `الفاز-سيكونز` | electrical | 825–895 | لوحات تحكم | فاز سيكونز, phase sequence, مراقب فازات |
| `relay.data.ts` | `الريلاي` | electrical | 906–998 | لوحات تحكم | ريلاي, relay |
| `inverter.data.ts` | `الانفرتر` | electrical | 1282–1400 | لوحات تحكم | انفرتر, inverter, VFD, انكودر |
| `motor.data.ts` | `محرك-المصعد` | electrical | 1411–1515 | محركات | محرك, موتور, motor, ملفات |
| `call-box.data.ts` | `لوحة-الطلبات` | electrical | 2168–2291 | لوحات تحكم, إكسسوارات | لوحة طلبات, أزرار, call box |
| `sensors.data.ts` | `حساسات-المصعد` | electrical | 2302–2492 | لوحات تحكم, معدات سلامة | حساس, سليكتور, selector, استوب |
| `brake.data.ts` | `فرامل-المصعد` | mechanical | 1526–1603 | محركات, معدات سلامة | فرامل, brake, بوبينة فرامل, تيل |
| `gearbox.data.ts` | `الجير-بوكس` | mechanical | 1614–1738 | محركات, كابلات | جير بوكس, تروس, وايرات, gearbox |
| `governor.data.ts` | `منظم-السرعة` | mechanical | 1749–1846 | معدات سلامة | باراشوت, منظم سرعة, governor |
| `cam.data.ts` | `الكامة` | mechanical | 1858–1930 | أبواب, لوحات تحكم | كامة, cam, موبينة |
| `door-lock.data.ts` | `أقفال-الأبواب` | mechanical | 1941–2047 | أبواب, معدات سلامة | كالون, قفل باب, door lock, شوكة |
| `doors.data.ts` | `أبواب-المصعد` | mechanical | 2058–2157 | أبواب | باب مصعد, طلمبة باب, door |

- [ ] **Step 1:** For each row, read its reference line-range, author `frontend-client/content/guides/<file>` per the template, register in `index.ts`.
- [ ] **Step 2:** After each guide (or each batch), run `cd frontend-client && npm test` — fix any invariant failure the validator names.
- [ ] **Step 3:** After all 16: `cd frontend-client && npm run build` — expect all 18 component routes statically generated.
- [ ] **Step 4: Commit** (one commit per guide if subagent-driven, or one batch commit)

```bash
git add frontend-client/content/guides
git commit -m "feat(guides): author remaining component guides (16)"
```

---

### Task 15: Foundational + appendix guides

Author these from the reference and register them. Same template; `foundational` category.

| file | slug | category | ref lines | notes |
|---|---|---|---|---|
| `voltage-circuits.data.ts` | `دوائر-الجهد` | foundational | 242–300 | 12/60/220/380V + الكبل المرن. Steps may describe per-voltage scope; safety: high-voltage 380V circuit. relatedPartCategories: ['لوحات تحكم','كابلات'] |
| `user-guidelines.data.ts` | `إرشادات-استخدام-المصعد` | foundational | 2548–2563 | 7 user-safety points. Frame `steps` as guidance; ≥1 safety warning is intrinsic. relatedPartCategories: ['معدات سلامة'] |
| `maintenance-requirements.data.ts` | `اشتراطات-الصيانة` | foundational | 2572–2585 | 10 machine-room/shaft requirements. relatedPartCategories: ['معدات سلامة','إكسسوارات'] |

> The reference's "كارتة الحماية" (lines 2502–2520) is a competitor product — DO NOT create a product page for it. Its safety concept (preventing the car from moving with doors open) may be folded as one bullet into `door-lock.data.ts` or `maintenance-requirements.data.ts` safety notes, with no brand mention.

- [ ] **Step 1:** Author the 3 files + register in `index.ts`.
- [ ] **Step 2:** `cd frontend-client && npm test && npm run build` — expect PASS.
- [ ] **Step 3: Commit**

```bash
git add frontend-client/content/guides
git commit -m "feat(guides): foundational + appendix guides (voltage, user, requirements)"
```

---

### Task 16: Symptom pages (derived SEO layer)

Author ~5 `symptom` guides that target how people search and cross-link to component guides via `relatedGuides`. These are synthesized from existing component `symptoms` — not new reference material.

| file | slug | relatedGuides (examples) |
|---|---|---|
| `sym-not-moving.data.ts` | `المصعد-لا-يتحرك` | الكونتاكتور, الأوفرلود, أقفال-الأبواب, كارتة-التشغيل |
| `sym-loud-noise.data.ts` | `المصعد-يصدر-صوت-عالي` | الجير-بوكس, محرك-المصعد, فرامل-المصعد |
| `sym-doors.data.ts` | `أبواب-المصعد-لا-تغلق` | أقفال-الأبواب, أبواب-المصعد, الكامة |
| `sym-vibration.data.ts` | `المصعد-يهتز` | الجير-بوكس, محرك-المصعد |
| `sym-stops-between.data.ts` | `المصعد-يقف-بين-الأدوار` | الانفرتر, حساسات-المصعد, كارتة-التشغيل |

For each: `category: 'symptom'`, a short `summaryAr`, `symptoms`, the 5 steps phrased as "how to narrow it down" pointing at the linked component guides, ≥1 safety warning, FAQ, and `relatedGuides` set. `relatedPartKeywords` can mirror the linked components.

- [ ] **Step 1:** Author the 5 files + register in `index.ts`.
- [ ] **Step 2:** `cd frontend-client && npm test && npm run build` — expect PASS; hub now shows a "حسب العَرَض" group.
- [ ] **Step 3: Commit**

```bash
git add frontend-client/content/guides
git commit -m "feat(guides): symptom-based SEO landing pages"
```

---

### Task 17: Regenerate bot KB + full verification

- [ ] **Step 1: Regenerate the chatbot KB from the now-complete guide set**

Run: `npx tsx scripts/generate-chatbot-kb.ts`
Expected: `generated <N> maintenance guides → backend KB` (N = all non-symptom guides ≈ 21).

- [ ] **Step 2: Backend tests green**

Run: `cd backend && npx jest src/chat --silent`
Expected: PASS (the prompt test still matches; the regenerated KB is larger).

- [ ] **Step 3: Frontend tests + build green**

Run: `cd frontend-client && npm test && npm run build`
Expected: invariants pass; all ~28 routes generate; `/sitemap.xml` + `/robots.txt` present.

- [ ] **Step 4: JSON-LD sanity check** (one guide)

Start the app or inspect a built page's HTML for `application/ld+json`; validate the JSON parses and contains `HowTo`, `FAQPage`, `BreadcrumbList`, `TechArticle`. (Optional: paste into Google Rich Results Test.)

- [ ] **Step 5: Manual chatbot smoke test** (requires `GEMINI_API_KEY`)

Send a chat message describing a fault (e.g. "المصعد بيفصل والمحرك بيسخن"). Expected: the bot diagnoses (overload), gives steps via `get_maintenance_guide`, includes a safety warning, recommends parts via `search_parts`, and links the guide page. If no API key in this environment, note it as a manual QA step.

- [ ] **Step 6: Commit the regenerated artifact**

```bash
git add backend/src/chat/knowledge/maintenance-guides.generated.ts
git commit -m "chore(chat): regenerate maintenance KB from full guide set"
```

- [ ] **Step 7: Finish the branch** — invoke `superpowers:finishing-a-development-branch` to choose merge/PR.

---

## Self-Review (author's check against the spec)

- **Spec §2 content model** → Task 2 (`types.ts`, exact fields, `validateGuides`). ✓
- **Spec §3 taxonomy (~28 pages)** → Tasks 3, 10, 14 (18 components), 15 (foundational+appendices), 16 (symptoms). ✓
- **Spec §4 data flow (single source → site + bot)** → content/guides consumed by pages (Tasks 7–9) and by the generator (Task 11). ✓
- **Spec §5 site + SEO (hub, [slug], JSON-LD, sitemap, robots, OG)** → Tasks 6, 7, 8, 9. ✓
- **Spec §6 chatbot (generated KB, get_maintenance_guide tool, prompt injection, safety mandate)** → Tasks 11, 12, 13. ✓
- **Spec §7 conversion linking (related parts on page + bot)** → Task 5 + Task 13 instruction. ✓
- **Spec §8 full coverage in v1** → Tasks 14–16 cover the whole reference. ✓
- **Copyright/transform + no competitor promotion** → stated in header, Tasks 3/10/14 ("own words"), Task 15 (karta protection handling). ✓
- **Branch reality (chat module on chatbot-persistence)** → Task 1. ✓
- **Placeholder scan:** system tasks contain full code; bulk-content tasks are template-driven with exact per-item parameters (slug, category, ref lines, categories, keywords) + validator-enforced structure — the Arabic prose is the deliverable, authored at execution from the cited reference ranges. No `TODO`/`TBD` left. ✓
- **Type consistency:** `MaintenanceGuide`, `GuideStep`, `STEP_KEYS`, `validateGuides`, `guideBySlug`, `allGuideSlugs`, `MAINTENANCE_GUIDES`, `MAINTENANCE_GUIDES_KB`, `getMaintenanceGuide`, `SYSTEM_PROMPT` used consistently across tasks. ✓
```
