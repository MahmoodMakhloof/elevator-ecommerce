# Montra Client Professional Polish Pass — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the Montra marketplace client (frontend-client, montralift.com) professional and error-free: full page audit + fixes, refined header/footer/adaptive hero, restructured how-it-works, new About page, and bilingual in-context guidance on the Projects/BOM and Cabin Designer flows.

**Architecture:** All work is in `frontend-client` (Next.js 16 App Router, React 19, Tailwind tokens from `MONTRA_DESIGN_SYSTEM.md`, framer-motion, zustand stores, custom i18n in `lib/i18n/translations.ts` with `ar`/`en` trees). No backend changes. New UI primitives go in `components/ui/`; all new strings go in BOTH `ar` and `en` trees (the `TranslationKeys` type is derived from `ar`, so TypeScript enforces parity).

**Tech Stack:** Next.js 16, React 19, Tailwind v4 tokens, framer-motion, @radix-ui/react-collapsible, lucide-react, zustand.

**Spec:** `docs/superpowers/specs/2026-06-10-client-redesign-polish-design.md`

**Verification baseline (no unit-test runner in frontend-client):** every code task must pass `npm run build` (or `npx tsc --noEmit` for speed mid-task) and a browser check of the touched page in BOTH locales. Dev server: `npm run dev` in `frontend-client` → http://localhost:3004 (backend NestJS on :3000 with MySQL in Docker must be running; see repo README / GO_LIVE.md).

**Conventions that MUST be followed (from `MONTRA_DESIGN_SYSTEM.md`):**
- Only token utilities (`bg-surface`, `text-muted-foreground`, `bg-ink`, `bg-electric`, `border-border`…). Never `slate-*`, `blue-600`, hex, or `dark:` color overrides.
- RTL-safe spacing: `ms-/me-/ps-/pe-/start-/end-` or explicit `ltr:`/`rtl:` pairs (see Header.tsx for examples).
- Quiet motion only: the shared `fadeUp` pattern (`opacity 0→1, y 12→0, 0.4s`).
- Radii: `rounded-lg`/`rounded-xl` max; shadows `shadow-xs/sm/md` only.

---

### Task 1: Full page-by-page audit

**Files:**
- Create: `docs/superpowers/audits/2026-06-10-client-audit.md`

No code changes in this task. Output is a findings document that drives Task 2.

- [ ] **Step 1: Ensure the stack is running**

```bash
# from repo root — MySQL must be up
docker compose -f docker-compose.dev.yml up -d mysql 2>/dev/null || docker ps | grep -i mysql
# backend (separate terminal / background)
cd backend && npm run start:dev
# client (separate terminal / background)
cd frontend-client && npm run dev
```
Expected: http://localhost:3004 renders the marketplace home; http://localhost:3000/api responds.

- [ ] **Step 2: Get a test customer login**

Check `backend/prisma/seed.ts` for seeded customer credentials (search for `customer` / `CLIENT` role users and their passwords). Record email + password for the logged-in audit passes.

- [ ] **Step 3: Audit every route, logged OUT, English, light mode**

Use chrome-devtools MCP (`new_page`, `navigate_page`, `list_console_messages`, `take_screenshot`). For each route below: load it, note (a) console errors/warnings, (b) broken links / 404s / dead ends, (c) raw untranslated keys or fallback English, (d) missing loading/empty/error states, (e) layout breakage.

Routes: `/`, `/items`, `/items/<existing-id>`, `/categories`, `/cart`, `/checkout`, `/login`, `/register`, `/how-it-works`, `/design-cabin`, `/design-cabin/configure`, `/favorites`, `/support`, `/support/new`.

Auth-gated routes while logged out (verify they redirect to `/login` cleanly rather than crash): `/orders`, `/projects`, `/profile`, `/returns`, `/cabin-orders`, `/project-orders`.

- [ ] **Step 4: Audit every route, logged IN (customer), English, light mode**

Log in via the UI with the seed credentials. Routes: `/`, `/orders`, `/orders/<id>`, `/projects`, `/projects/new`, `/projects/<id>` (BOM tab + offers tab), `/project-orders`, `/project-orders/<id>`, `/design-cabin/configure` → `/design-cabin/manufacturer` → `/design-cabin/review` (walk the full flow), `/cabin-orders`, `/cabin-orders/<id>`, `/checkout` (with item in cart), `/checkout/complete`, `/returns`, `/returns/new`, `/returns/<id>`, `/support/<id>`, `/invoice/<id>`, `/profile`, `/favorites`.

- [ ] **Step 5: Arabic + dark + mobile passes**

- Toggle language to Arabic; re-visit every route from Steps 3–4; note untranslated strings, broken RTL layout (misaligned icons, wrong-side drawers, LTR-stuck numbers that should stay LTR are OK).
- Toggle dark mode; spot-check every route for unreadable contrast / hardcoded light colors.
- `resize_page` to 390×844; spot-check every route for horizontal overflow and unusable controls.

- [ ] **Step 6: Write the audit doc**

Create `docs/superpowers/audits/2026-06-10-client-audit.md` with one table per category:

```markdown
# Client Audit — 2026-06-10

## P0 — Errors (console errors, crashes, broken flows)
| # | Route | Locale/Theme | Finding | Repro |
## P1 — UX gaps (dead ends, missing states, broken links)
| # | Route | Finding |
## P2 — i18n gaps (untranslated/RTL)
| # | Route | String / element |
## P3 — Visual polish (overflow, dark-mode, spacing)
| # | Route | Finding |
```

Every finding numbered (P0-1, P0-2, …) so Task 2 commits can reference them.

- [ ] **Step 7: Commit**

```bash
git add docs/superpowers/audits/2026-06-10-client-audit.md
git commit -m "docs(audit): client marketplace page-by-page audit findings"
```

---

### Task 2: Fix all audit findings

**Files:** determined by Task 1 findings (client pages/components only).

This task is intentionally process-shaped: the findings are unknowable until Task 1 runs. The rules below are mandatory.

- [ ] **Step 1: Fix P0 findings one by one**

For each P0: reproduce in the browser → fix (smallest correct change, token/RTL conventions above) → reload and confirm console is clean and flow completes → `git commit -m "fix(client): <short description> (audit P0-<n>)"`. One commit per finding or per tightly-related group.

- [ ] **Step 2: Fix P1 findings**

Missing empty states use `components/ui/empty-state.tsx` (with a CTA link); missing error states use `components/ui/error-state.tsx` (with retry); missing loading states use `components/ui/skeleton.tsx`. Dead-end pages get a clear CTA back into the flow. Same commit discipline (`audit P1-<n>`).

- [ ] **Step 3: Fix P2 i18n findings**

Every hardcoded string moves into `lib/i18n/translations.ts` under the page's existing section, in BOTH `ar` and `en`. RTL breakage is fixed with logical properties (`ms-`, `ps-`, `start-`) — never by `dir`-specific absolute values.

- [ ] **Step 4: Fix P3 visual findings, then verify the batch**

```bash
cd frontend-client && npm run build
```
Expected: build succeeds, no type errors. Re-visit each fixed route once in AR + dark to confirm no regression. Commit remaining fixes.

---

### Task 3: i18n — add `about`, `guidance`, and new nav/home/footer keys

**Files:**
- Modify: `frontend-client/lib/i18n/translations.ts` (sections live in `ar:` starting line ~5 and `en:` starting line ~778)

The `TranslationKeys` type derives from the `ar` tree, so adding to `ar` and forgetting `en` fails the build — add both, same shape.

- [ ] **Step 1: Add `nav.about` and new `home` keys**

In `ar.nav` add: `about: 'من نحن'`, `company: 'الشركة'`. In `en.nav` add: `about: 'About us'`, `company: 'Company'`.

In `ar.home` add:
```ts
welcome: {
  greeting: 'مرحباً بعودتك',
  subtitle: 'تابع طلباتك ومشاريعك أو ابحث عن قطعة جديدة',
  myOrders: 'طلباتي',
  myProjects: 'مشاريعي',
  designCabin: 'صمّم كابينتك',
},
hero2: {
  shopParts: 'تسوّق قطع الغيار',
  shopPartsDesc: 'آلاف القطع الأصلية من موردين معتمدين',
  startProject: 'ابدأ مشروعاً',
  startProjectDesc: 'ارفع قائمة احتياجاتك واستقبل عروض الموردين',
  designCabin: 'صمّم كابينتك',
  designCabinDesc: 'صمّم كابينة مصعدك واطلبها من المصنّع مباشرة',
  trustVerified: 'موردون معتمدون',
  trustSecure: 'دفع آمن',
  trustRegion: 'تغطية مصر والخليج',
},
```
And the matching `en.home`:
```ts
welcome: {
  greeting: 'Welcome back',
  subtitle: 'Track your orders and projects, or find a new part',
  myOrders: 'My orders',
  myProjects: 'My projects',
  designCabin: 'Design your cabin',
},
hero2: {
  shopParts: 'Shop parts',
  shopPartsDesc: 'Thousands of genuine parts from verified suppliers',
  startProject: 'Start a project',
  startProjectDesc: 'Upload your requirements and receive supplier offers',
  designCabin: 'Design your cabin',
  designCabinDesc: 'Design your elevator cabin and order it straight from the manufacturer',
  trustVerified: 'Verified suppliers',
  trustSecure: 'Secure payment',
  trustRegion: 'Egypt & Gulf coverage',
},
```

- [ ] **Step 2: Add the `guidance` section (both trees)**

```ts
// ar
guidance: {
  howThisWorks: 'كيف تعمل هذه الصفحة',
  hide: 'إخفاء',
  show: 'عرض الخطوات',
  learnMore: 'اعرف المزيد',
  projects: {
    title: 'كيف تعمل المشاريع',
    step1: 'أنشئ مشروعاً جديداً وحدّد تفاصيل المبنى والمصعد',
    step2: 'أضف القطع المطلوبة إلى قائمة الاحتياجات (BOM)',
    step3: 'استقبل عروض الأسعار من الموردين المعتمدين',
    step4: 'قارن العروض واقبل الأنسب لك',
    step5: 'تابع التوريد والفواتير حتى اكتمال المشروع',
  },
  bom: {
    addTip: 'ابحث برقم القطعة أو اختر من الفئات، ثم حدّد الكمية لكل قطعة',
    quantityTip: 'الكمية الإجمالية المطلوبة لكامل المشروع',
    offersTip: 'ستصلك العروض هنا فور تقديمها من الموردين — قارن السعر ومدة التوريد قبل القبول',
  },
  cabin: {
    title: 'كيف يعمل مصمم الكابينة',
    step1: 'حدّد مقاسات الكابينة ونوع الباب',
    step2: 'اختر الخامات والتشطيبات لكل جزء',
    step3: 'اختر المصنّع المناسب وقارن الأسعار',
    step4: 'راجع التصميم والسعر النهائي ثم أكّد الطلب',
    dimensionsTip: 'المقاسات الداخلية الصافية للكابينة بالمليمتر',
    materialsTip: 'يتغيّر السعر تلقائياً حسب الخامة المختارة لكل جزء',
    manufacturerTip: 'الأسعار تشمل التصنيع فقط — يُتفق على التركيب مع المصنّع',
  },
  checkout: {
    title: 'خطوات إتمام الطلب',
    step1: 'راجع القطع والكميات في سلتك',
    step2: 'أدخل عنوان التوصيل وبيانات التواصل',
    step3: 'اختر طريقة الدفع وأكّد الطلب',
    step4: 'تابع حالة الطلب من صفحة طلباتي',
  },
},
// en
guidance: {
  howThisWorks: 'How this page works',
  hide: 'Hide',
  show: 'Show steps',
  learnMore: 'Learn more',
  projects: {
    title: 'How projects work',
    step1: 'Create a project and define your building & elevator details',
    step2: 'Add the parts you need to the bill of materials (BOM)',
    step3: 'Receive price offers from verified suppliers',
    step4: 'Compare offers and accept the best one',
    step5: 'Track delivery and invoices until the project completes',
  },
  bom: {
    addTip: 'Search by part number or browse categories, then set a quantity per part',
    quantityTip: 'Total quantity needed for the whole project',
    offersTip: 'Supplier offers appear here as they come in — compare price and lead time before accepting',
  },
  cabin: {
    title: 'How the cabin designer works',
    step1: 'Set your cabin dimensions and door type',
    step2: 'Pick materials and finishes for each part',
    step3: 'Choose a manufacturer and compare prices',
    step4: 'Review the design and final price, then confirm your order',
    dimensionsTip: 'Net internal cabin dimensions in millimeters',
    materialsTip: 'The price updates automatically based on the material chosen for each part',
    manufacturerTip: 'Prices cover manufacturing only — installation is agreed with the manufacturer',
  },
  checkout: {
    title: 'Checkout steps',
    step1: 'Review the parts and quantities in your cart',
    step2: 'Enter your delivery address and contact details',
    step3: 'Choose a payment method and confirm the order',
    step4: 'Track your order from the My Orders page',
  },
},
```

- [ ] **Step 3: Add the `about` section (both trees)**

```ts
// ar
about: {
  badge: 'عن مونترا',
  title: 'سوق موثوق لصناعة المصاعد',
  description: 'مونترا ماركت بليس منصة متخصصة تجمع مشتري قطع غيار المصاعد بالموردين والمصنّعين المعتمدين في مصر والخليج — في مكان واحد وبتجربة احترافية.',
  story: {
    eyebrow: 'قصتنا',
    title: 'من خبرة المصاعد إلى منصة رقمية',
    p1: 'وُلدت مونترا من داخل صناعة المصاعد، حيث رأينا فرق الصيانة والمقاولين يهدرون أياماً في البحث عن قطعة أصلية أو مقارنة أسعار الموردين عبر المكالمات والرسائل.',
    p2: 'بنينا المنصة لتختصر هذه الرحلة: كتالوج موحّد، موردون معتمدون، عروض أسعار تنافسية للمشاريع، ومصمم كابينة يصل بك إلى المصنّع مباشرة.',
  },
  mission: {
    eyebrow: 'مهمتنا',
    title: 'نرفع كفاءة سوق المصاعد',
    description: 'أن يجد كل مهندس مشتريات ومقاول وشركة صيانة القطعة الصحيحة بالسعر العادل وفي الوقت المناسب — بشفافية كاملة.',
  },
  buyers: {
    title: 'لمشتري القطع والمقاولين',
    point1: 'كتالوج واسع بأسعار واضحة وتوفر حقيقي',
    point2: 'عروض موردين تنافسية لمشاريعك الكاملة',
    point3: 'تتبع الطلبات والفواتير والمرتجعات في حساب واحد',
  },
  suppliers: {
    title: 'للموردين والمصنّعين',
    point1: 'وصول مباشر إلى مشترين جادّين في مصر والخليج',
    point2: 'إدارة المنتجات والعروض والطلبات من لوحة واحدة',
    point3: 'مدفوعات منظمة وتقارير واضحة',
  },
  values: {
    eyebrow: 'قيمنا',
    title: 'ما نلتزم به',
    trust: { title: 'الثقة', description: 'موردون معتمدون وتقييمات حقيقية وضمانات واضحة' },
    quality: { title: 'الجودة الهندسية', description: 'قطع أصلية ومواصفات دقيقة وتوثيق كامل' },
    region: { title: 'خبرة إقليمية', description: 'فهم عميق لسوق مصر والخليج ومتطلباته' },
  },
  cta: {
    title: 'جاهز تبدأ؟',
    description: 'تصفّح الكتالوج أو أنشئ مشروعك الأول واستقبل عروض الموردين.',
    browse: 'تصفّح القطع',
    contact: 'تواصل معنا',
  },
},
// en
about: {
  badge: 'About Montra',
  title: 'The trusted marketplace for the elevator industry',
  description: 'Montra Marketplace connects elevator parts buyers with verified suppliers and manufacturers across Egypt and the Gulf — in one place, with a professional experience.',
  story: {
    eyebrow: 'Our story',
    title: 'From elevator expertise to a digital platform',
    p1: 'Montra was born inside the elevator industry, where we watched maintenance teams and contractors lose days hunting for a genuine part or comparing supplier prices over calls and messages.',
    p2: 'We built the platform to shorten that journey: a unified catalog, verified suppliers, competitive project offers, and a cabin designer that connects you straight to the manufacturer.',
  },
  mission: {
    eyebrow: 'Our mission',
    title: 'Raising the efficiency of the elevator market',
    description: 'Every procurement engineer, contractor, and maintenance company should find the right part at a fair price, on time — with full transparency.',
  },
  buyers: {
    title: 'For buyers & contractors',
    point1: 'A wide catalog with clear prices and real availability',
    point2: 'Competitive supplier offers for your full projects',
    point3: 'Orders, invoices, and returns tracked in one account',
  },
  suppliers: {
    title: 'For suppliers & manufacturers',
    point1: 'Direct access to serious buyers in Egypt and the Gulf',
    point2: 'Manage products, offers, and orders from one dashboard',
    point3: 'Organized payouts and clear reporting',
  },
  values: {
    eyebrow: 'Our values',
    title: 'What we stand for',
    trust: { title: 'Trust', description: 'Verified suppliers, real reviews, and clear guarantees' },
    quality: { title: 'Engineering quality', description: 'Genuine parts, precise specifications, full documentation' },
    region: { title: 'Regional expertise', description: 'Deep understanding of the Egypt & Gulf market and its needs' },
  },
  cta: {
    title: 'Ready to start?',
    description: 'Browse the catalog or create your first project and receive supplier offers.',
    browse: 'Browse parts',
    contact: 'Contact us',
  },
},
```

- [ ] **Step 4: Add `footer.company` key**

`ar.footer`: add `company: 'الشركة'`, `marketplace: 'السوق'`. `en.footer`: add `company: 'Company'`, `marketplace: 'Marketplace'`.

- [ ] **Step 5: Verify types and commit**

```bash
cd frontend-client && npx tsc --noEmit
```
Expected: PASS (any `en`/`ar` shape mismatch fails here).

```bash
git add lib/i18n/translations.ts
git commit -m "feat(i18n): about, guidance, welcome-band, and company nav strings (ar+en)"
```

---

### Task 4: Guidance primitives — `GuidancePanel`, `StepHint`, `InfoTip`

**Files:**
- Create: `frontend-client/components/ui/guidance-panel.tsx`
- Create: `frontend-client/components/ui/step-hint.tsx`
- Create: `frontend-client/components/ui/info-tip.tsx`

- [ ] **Step 1: Create `guidance-panel.tsx`**

```tsx
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BookOpen, ChevronDown, ListChecks } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

interface GuidancePanelProps {
  /** unique per page, e.g. "projects" — persisted as montra-guidance-<storageKey> */
  storageKey: string;
  title: string;
  steps: string[];
  /** deep link into /how-it-works#anchor */
  learnMoreHref?: string;
  className?: string;
}

export function GuidancePanel({
  storageKey,
  title,
  steps,
  learnMoreHref,
  className,
}: GuidancePanelProps) {
  const { t } = useI18n();
  const key = `montra-guidance-${storageKey}`;
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(true);

  useEffect(() => {
    setMounted(true);
    try {
      if (localStorage.getItem(key) === "collapsed") setOpen(false);
    } catch {}
  }, [key]);

  const toggle = () => {
    const next = !open;
    setOpen(next);
    try {
      localStorage.setItem(key, next ? "open" : "collapsed");
    } catch {}
  };

  return (
    <section
      aria-label={title}
      className={cn(
        "overflow-hidden rounded-lg border border-info/30 bg-info-soft",
        className
      )}
    >
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-start"
      >
        <span className="flex items-center gap-2.5 text-sm font-semibold text-foreground">
          <ListChecks className="h-4.5 w-4.5 shrink-0 text-info" />
          {title}
        </span>
        <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          {mounted && (open ? t.guidance.hide : t.guidance.show)}
          <ChevronDown
            className={cn("h-4 w-4 transition-transform duration-200", open && "rotate-180")}
          />
        </span>
      </button>

      {mounted && open && (
        <div className="border-t border-info/20 px-4 pb-4 pt-3">
          <ol className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {steps.map((step, i) => (
              <li key={i} className="flex items-start gap-2.5 text-sm text-foreground/85">
                <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-info/15 text-[11px] font-bold text-info">
                  {i + 1}
                </span>
                <span className="leading-snug">{step}</span>
              </li>
            ))}
          </ol>
          {learnMoreHref && (
            <Link
              href={learnMoreHref}
              className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-info hover:underline"
            >
              <BookOpen className="h-3.5 w-3.5" />
              {t.guidance.learnMore}
            </Link>
          )}
        </div>
      )}
    </section>
  );
}
```

- [ ] **Step 2: Create `step-hint.tsx`**

```tsx
import { Info } from "lucide-react";
import { cn } from "@/lib/utils";

interface StepHintProps {
  children: React.ReactNode;
  className?: string;
}

export function StepHint({ children, className }: StepHintProps) {
  return (
    <p
      className={cn(
        "flex items-start gap-1.5 text-xs leading-relaxed text-muted-foreground",
        className
      )}
    >
      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-info" />
      <span>{children}</span>
    </p>
  );
}
```

- [ ] **Step 3: Create `info-tip.tsx`** (pure CSS hover/focus tooltip — no new dependency; tap = focus on mobile)

```tsx
"use client";

import { HelpCircle } from "lucide-react";
import { cn } from "@/lib/utils";

interface InfoTipProps {
  text: string;
  className?: string;
}

export function InfoTip({ text, className }: InfoTipProps) {
  return (
    <span className={cn("group relative inline-flex", className)}>
      <button
        type="button"
        aria-label={text}
        className="rounded-full text-muted-foreground outline-none transition-colors hover:text-info focus-visible:ring-2 focus-visible:ring-ring"
      >
        <HelpCircle className="h-3.5 w-3.5" />
      </button>
      <span
        role="tooltip"
        className="pointer-events-none invisible absolute bottom-full z-50 mb-1.5 w-56 rounded-md border border-border bg-popover px-3 py-2 text-xs leading-relaxed text-popover-foreground opacity-0 shadow-md transition-opacity duration-150 group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100 start-1/2 ltr:-translate-x-1/2 rtl:translate-x-1/2"
      >
        {text}
      </span>
    </span>
  );
}
```

- [ ] **Step 4: Verify and commit**

```bash
cd frontend-client && npx tsc --noEmit
git add components/ui/guidance-panel.tsx components/ui/step-hint.tsx components/ui/info-tip.tsx
git commit -m "feat(client): GuidancePanel, StepHint, InfoTip guidance primitives"
```

---

### Task 5: Header — About link, Company grouping, grouped mobile menu

**Files:**
- Modify: `frontend-client/components/layout/Header.tsx`

The header already has desktop + mobile search and is well built — this is a refinement, not a rebuild.

- [ ] **Step 1: Restructure desktop nav**

Replace the `navLinks` array (lines 51–57) with:

```tsx
const navLinks = [
  { href: "/", label: t.nav.home, icon: LayoutGrid },
  { href: "/items", label: t.nav.items, icon: Package },
  { href: "/design-cabin", label: locale === "ar" ? "صمّم كابينتك" : "Design your cabin", icon: Boxes },
  ...(user ? [{ href: "/projects", label: t.nav.projects, icon: FileText }] : []),
];

const companyLinks = [
  { href: "/how-it-works", label: t.nav.howItWorks, icon: FileText },
  { href: "/about", label: t.nav.about, icon: Building2 },
  { href: "/support", label: t.nav.support, icon: LifeBuoy },
];
```

Import `Building2` from `lucide-react`. After the `navLinks.map(...)` in the desktop `<nav>` (line ~161), add a quiet "Company" dropdown using the existing DropdownMenu primitives:

```tsx
<DropdownMenu>
  <DropdownMenuTrigger asChild>
    <button
      className={cn(
        "flex items-center gap-1 rounded-full px-3.5 py-2 text-sm font-semibold transition-colors",
        companyLinks.some((l) => isActive(l.href))
          ? "text-foreground"
          : "text-muted-foreground hover:bg-muted hover:text-foreground"
      )}
    >
      {t.nav.company}
      <ChevronDown className="h-3.5 w-3.5" />
    </button>
  </DropdownMenuTrigger>
  <DropdownMenuContent align="end" className="w-48">
    {companyLinks.map((link) => (
      <DropdownMenuItem key={link.href} asChild>
        <Link href={link.href}>{link.label}</Link>
      </DropdownMenuItem>
    ))}
  </DropdownMenuContent>
</DropdownMenu>
```

Import `ChevronDown` from `lucide-react`. Remove the old `/how-it-works` entry from `navLinks` (it now lives in `companyLinks`).

- [ ] **Step 2: Group the mobile menu**

Replace the flat mobile `<nav>` list (lines 315–348) with three labeled groups rendered from data. Keep the existing link row JSX exactly as-is; only wrap it in groups:

```tsx
const mobileGroups = [
  {
    label: locale === "ar" ? "التسوق" : "Shop",
    links: [
      { href: "/items", label: t.nav.items, icon: Package },
      { href: "/categories", label: t.nav.categories, icon: LayoutGrid },
      { href: "/design-cabin", label: locale === "ar" ? "صمّم كابينتك" : "Design your cabin", icon: Boxes },
    ],
  },
  ...(user
    ? [{
        label: locale === "ar" ? "أعمالي" : "My work",
        links: [
          { href: "/projects", label: t.nav.projects, icon: FileText },
          { href: "/orders", label: t.nav.orders, icon: Package },
          { href: "/favorites", label: t.nav.favorites, icon: Heart },
        ],
      }]
    : [{
        label: locale === "ar" ? "أعمالي" : "My work",
        links: [{ href: "/favorites", label: t.nav.favorites, icon: Heart }],
      }]),
  {
    label: t.nav.company,
    links: companyLinks,
  },
];
```

In the drawer, render `mobileGroups.map((group) => ...)` with a group label `<p className="px-3 pb-1 pt-4 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{group.label}</p>` followed by the existing per-link JSX.

- [ ] **Step 3: Verify in browser and commit**

Load http://localhost:3004 in EN and AR: Company dropdown opens with How it works / About / Support; mobile drawer (390px width) shows three labeled groups; active-link underline still animates; drawer slides from the correct side in RTL.

```bash
cd frontend-client && npx tsc --noEmit
git add components/layout/Header.tsx
git commit -m "feat(client): header company dropdown + grouped mobile menu"
```

(The `/about` route 404s until Task 9 — acceptable within the same plan; note it.)

---

### Task 6: Footer — Marketplace/Company columns + About link

**Files:**
- Modify: `frontend-client/components/layout/Footer.tsx`

The current footer is solid (brand / quick links / resources / contact). Reorganize the two middle columns and add About.

- [ ] **Step 1: Replace the two link lists**

Replace `quickLinks` and `resources` (lines 20–32) with:

```tsx
const marketplaceLinks = [
  { label: t.nav.items, href: "/items" },
  { label: t.nav.categories, href: "/categories" },
  { label: locale === "ar" ? "صمّم كابينتك" : "Design your cabin", href: "/design-cabin" },
  { label: t.nav.projects, href: "/projects" },
];

const companyLinks = [
  { label: t.nav.about, href: "/about" },
  { label: t.nav.howItWorks, href: "/how-it-works" },
  { label: t.nav.support, href: "/support" },
  { label: t.footer.termsOfService, href: "/support" },
  { label: t.footer.privacyPolicy, href: "/support" },
];
```

Update the two column headings to `{t.footer.marketplace}` and `{t.footer.company}` and render the new arrays with the existing link JSX (hover-dash animation stays).

- [ ] **Step 2: Verify and commit**

Check footer in EN/AR + dark mode at 3004: four columns aligned, RTL hover dash animates from the correct side.

```bash
cd frontend-client && npx tsc --noEmit
git add components/layout/Footer.tsx
git commit -m "feat(client): footer marketplace/company columns with about link"
```

---

### Task 7: Adaptive home hero

**Files:**
- Modify: `frontend-client/components/home/HomeContent.tsx` (hero section lines 156–293)

- [ ] **Step 1: Wire auth state**

Add imports and state at the top of `HomeContent`:

```tsx
import { useAuthStore } from "@/lib/store/auth.store";
// inside component:
const { user } = useAuthStore();
const [mounted, setMounted] = useState(false);
useEffect(() => setMounted(true), []);
const isCustomer = mounted && !!user;
```

(`mounted` guard prevents hydration mismatch with the persisted zustand store — same pattern as Header.tsx.)

- [ ] **Step 2: Add the three entry cards to the visitor hero**

In the visitor hero, replace the two "Primary CTAs" buttons (lines 218–245) with three entry cards (full-width row under the search form):

```tsx
const entryCards = [
  { href: "/items", icon: Package, title: t.home.hero2.shopParts, desc: t.home.hero2.shopPartsDesc },
  { href: "/projects/new", icon: FileText, title: t.home.hero2.startProject, desc: t.home.hero2.startProjectDesc },
  { href: "/design-cabin", icon: Boxes, title: t.home.hero2.designCabin, desc: t.home.hero2.designCabinDesc },
];
```

```tsx
<motion.div
  {...fadeUp}
  transition={{ ...fadeUp.transition, delay: 0.2 }}
  className="mt-6 grid gap-3 sm:grid-cols-3"
>
  {entryCards.map((card) => {
    const Icon = card.icon;
    return (
      <Link
        key={card.href}
        href={card.href}
        className="group rounded-lg border border-ink-foreground/12 bg-ink-foreground/[0.06] p-4 backdrop-blur-sm transition-colors hover:border-electric/50 hover:bg-ink-foreground/10"
      >
        <Icon className="h-5 w-5 text-electric" />
        <p className="mt-2.5 text-sm font-semibold text-ink-foreground">{card.title}</p>
        <p className="mt-1 text-xs leading-relaxed text-ink-foreground/65">{card.desc}</p>
      </Link>
    );
  })}
</motion.div>
```

Import `Boxes` from `lucide-react`. Replace the "slim process strip" (lines 247–268) with a one-line trust strip:

```tsx
<motion.div
  {...fadeUp}
  transition={{ ...fadeUp.transition, delay: 0.25 }}
  className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-ink-foreground/70"
>
  {[t.home.hero2.trustVerified, t.home.hero2.trustSecure, t.home.hero2.trustRegion].map((item) => (
    <span key={item} className="flex items-center gap-1.5">
      <CheckCircle2 className="h-4 w-4 text-success" />
      {item}
    </span>
  ))}
</motion.div>
```

- [ ] **Step 3: Add the compact logged-in band**

Wrap the existing tall hero in `{!isCustomer && (...)}` and add before it:

```tsx
{isCustomer && (
  <section className="border-b border-border bg-ink text-ink-foreground">
    <div className="container mx-auto flex flex-col gap-4 px-4 py-8 sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
      <div>
        <h1 className="text-xl font-bold tracking-tight md:text-2xl">
          {t.home.welcome.greeting}{user?.name ? `، ${user.name}` : ""}
        </h1>
        <p className="mt-1 text-sm text-ink-foreground/70">{t.home.welcome.subtitle}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2.5">
        <form onSubmit={handleSearch} role="search" className="relative">
          <Search className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground start-3" />
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.items.searchPlaceholder}
            aria-label={t.items.searchPlaceholder}
            className="h-10 w-56 ps-9 md:w-64"
          />
        </form>
        <Button asChild size="sm" variant="outline" className="border-ink-foreground/25 bg-ink-foreground/5 text-ink-foreground hover:bg-ink-foreground/10">
          <Link href="/orders">{t.home.welcome.myOrders}</Link>
        </Button>
        <Button asChild size="sm" variant="outline" className="border-ink-foreground/25 bg-ink-foreground/5 text-ink-foreground hover:bg-ink-foreground/10">
          <Link href="/projects">{t.home.welcome.myProjects}</Link>
        </Button>
        <Button asChild size="sm" variant="electric">
          <Link href="/design-cabin">{t.home.welcome.designCabin}</Link>
        </Button>
      </div>
    </div>
  </section>
)}
```

Note: `، ` is the Arabic comma — for EN locale render `, ` instead: `{user?.name ? (locale === "ar" ? `، ${user.name}` : `, ${user.name}`) : ""}`.

- [ ] **Step 4: Verify and commit**

Browser at 3004: logged out → tall hero with 3 entry cards + trust strip; log in → compact band, products immediately visible; AR layout correct; no hydration warnings in console.

```bash
cd frontend-client && npx tsc --noEmit
git add components/home/HomeContent.tsx
git commit -m "feat(client): adaptive home hero — entry cards for visitors, compact band for customers"
```

---

### Task 8: Home widget polish

**Files:**
- Modify: `frontend-client/components/home/HomeContent.tsx` (sections below the hero, lines ~295–831)

- [ ] **Step 1: Sweep every section below the hero**

Read the remainder of `HomeContent.tsx`. For each section (banners, categories, featured items, regular items, featured traders, how-it-works strip, benefits, CTA), enforce:
- A `SectionHeader` with eyebrow + title (+ description where present) — consistent `align` usage.
- A "view all" link (`<Button variant="ghost" asChild><Link href="/items">…)` on every product/category/trader section, using existing keys (`t.common.viewAll` if present in translations — check; otherwise add `common.viewAll: 'عرض الكل'` / `'View all'` in Task 3 style, both trees).
- Loading: `Skeleton` rows where data is client-fetched (categories already has this — verify others).
- Empty: `EmptyState` with a CTA when an array prop is empty (no blank sections).
- Error: categories already has `ErrorState` + retry — verify it renders.

- [ ] **Step 2: Verify and commit**

Browser check home in EN/AR, light/dark, 390px + desktop. Temporarily block the API (stop backend) and reload home to confirm error/empty states render rather than blank sections; restart backend after.

```bash
cd frontend-client && npx tsc --noEmit
git add components/home/HomeContent.tsx lib/i18n/translations.ts
git commit -m "polish(client): consistent section headers, view-all links, empty/error states on home"
```

---

### Task 9: About page

**Files:**
- Create: `frontend-client/app/about/page.tsx`

- [ ] **Step 1: Create the page**

Client component following the how-it-works page conventions (ink hero + sectioned body, `fadeUp` motion, SectionHeader). Structure (all copy from `t.about.*` added in Task 3):

```tsx
"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { SectionHeader } from "@/components/ui/section-header";
import { useI18n } from "@/lib/i18n";
import {
  Building2, ShieldCheck, Cog, MapPin, Package, FileText,
  CheckCircle2, ArrowRight, Users, Factory,
} from "lucide-react";

const fadeUp = {
  initial: { opacity: 0, y: 12 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: "-60px" },
  transition: { duration: 0.4, ease: "easeOut" as const },
};

export default function AboutPage() {
  const { t, dir } = useI18n();

  const values = [
    { icon: ShieldCheck, ...t.about.values.trust },
    { icon: Cog, ...t.about.values.quality },
    { icon: MapPin, ...t.about.values.region },
  ];

  return (
    <div className="-mx-4 -my-4 min-h-screen overflow-x-hidden pb-20 sm:-mx-6 sm:-my-6 lg:-mx-8 lg:-my-8" dir={dir}>
      {/* HERO — same ink treatment as how-it-works */}
      <section className="relative overflow-hidden bg-ink pb-20 pt-20 text-ink-foreground md:pb-24 md:pt-24">
        <div className="blueprint-grid pointer-events-none absolute inset-0" />
        <div className="container relative z-10 mx-auto px-4 md:px-6">
          <div className="mx-auto max-w-3xl space-y-6 text-center">
            <Badge variant="electric" className="bg-electric/15">
              <Building2 className="size-3.5" />
              {t.about.badge}
            </Badge>
            <h1 className="text-4xl font-bold tracking-tight md:text-5xl">{t.about.title}</h1>
            <p className="mx-auto max-w-2xl text-lg leading-relaxed text-ink-foreground/75">
              {t.about.description}
            </p>
          </div>
        </div>
      </section>

      {/* STORY */}
      <section className="container mx-auto px-4 py-16 md:px-6 md:py-20">
        <motion.div {...fadeUp} className="mx-auto max-w-3xl">
          <SectionHeader align="center" eyebrow={t.about.story.eyebrow} title={t.about.story.title} />
          <div className="mt-6 space-y-4 text-base leading-relaxed text-muted-foreground">
            <p>{t.about.story.p1}</p>
            <p>{t.about.story.p2}</p>
          </div>
        </motion.div>
      </section>

      {/* MISSION band */}
      <section className="border-y border-border bg-surface py-16 md:py-20">
        <motion.div {...fadeUp} className="container mx-auto max-w-3xl px-4 text-center md:px-6">
          <SectionHeader align="center" eyebrow={t.about.mission.eyebrow} title={t.about.mission.title} description={t.about.mission.description} />
        </motion.div>
      </section>

      {/* BUYERS / SUPPLIERS two-up */}
      <section className="container mx-auto grid gap-6 px-4 py-16 md:grid-cols-2 md:px-6 md:py-20">
        {[
          { icon: Users, title: t.about.buyers.title, points: [t.about.buyers.point1, t.about.buyers.point2, t.about.buyers.point3] },
          { icon: Factory, title: t.about.suppliers.title, points: [t.about.suppliers.point1, t.about.suppliers.point2, t.about.suppliers.point3] },
        ].map((side) => {
          const Icon = side.icon;
          return (
            <motion.div key={side.title} {...fadeUp}>
              <Card className="h-full">
                <CardContent className="space-y-4 p-6">
                  <span className="grid h-10 w-10 place-items-center rounded-lg bg-accent text-primary"><Icon className="h-5 w-5" /></span>
                  <h3 className="text-lg font-semibold">{side.title}</h3>
                  <ul className="space-y-2.5">
                    {side.points.map((p) => (
                      <li key={p} className="flex items-start gap-2 text-sm text-muted-foreground">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                        {p}
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            </motion.div>
          );
        })}
      </section>

      {/* VALUES */}
      <section className="border-y border-border bg-surface py-16 md:py-20">
        <div className="container mx-auto px-4 md:px-6">
          <motion.div {...fadeUp} className="mb-10">
            <SectionHeader align="center" eyebrow={t.about.values.eyebrow} title={t.about.values.title} />
          </motion.div>
          <div className="grid gap-5 md:grid-cols-3">
            {values.map((v) => {
              const Icon = v.icon;
              return (
                <motion.div key={v.title} {...fadeUp}>
                  <Card className="h-full text-center">
                    <CardContent className="space-y-3 p-6">
                      <span className="mx-auto grid h-10 w-10 place-items-center rounded-lg bg-accent text-primary"><Icon className="h-5 w-5" /></span>
                      <h3 className="font-semibold">{v.title}</h3>
                      <p className="text-sm leading-relaxed text-muted-foreground">{v.description}</p>
                    </CardContent>
                  </Card>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="container mx-auto px-4 py-16 md:px-6 md:py-20">
        <motion.div {...fadeUp} className="rounded-lg bg-ink px-6 py-12 text-center text-ink-foreground md:py-16">
          <h2 className="text-2xl font-bold tracking-tight md:text-3xl">{t.about.cta.title}</h2>
          <p className="mx-auto mt-3 max-w-xl text-ink-foreground/75">{t.about.cta.description}</p>
          <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Button asChild size="lg" variant="electric">
              <Link href="/items"><Package className="h-5 w-5" />{t.about.cta.browse}</Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="border-ink-foreground/25 bg-ink-foreground/5 text-ink-foreground hover:bg-ink-foreground/10">
              <Link href="/support"><FileText className="h-5 w-5" />{t.about.cta.contact}</Link>
            </Button>
          </div>
        </motion.div>
      </section>
    </div>
  );
}
```

Note: confirm `Badge` supports `variant="electric"` and `Button` supports `variant="electric"` (both used on how-it-works/home — they do; if a type error appears, match the variants used in `app/how-it-works/page.tsx`). Confirm the `-mx-4 -my-4 …` wrapper matches how-it-works (the app shell adds page padding; this full-bleed wrapper is the established pattern).

- [ ] **Step 2: Verify and commit**

Browser: `/about` in EN + AR + dark + 390px; header Company dropdown navigates to it; no console errors.

```bash
cd frontend-client && npx tsc --noEmit
git add app/about/page.tsx
git commit -m "feat(client): about page (bilingual, ink hero, story/mission/values/cta)"
```

---

### Task 10: How-it-works — journey anchors + in-page nav + journey CTAs

**Files:**
- Modify: `frontend-client/app/how-it-works/page.tsx`

The page already explains the flows well (822 lines, hero + Method1Flow + sections). This task adds structure, not a rewrite: stable anchors, an in-page journey nav, and a clear CTA per journey, so guidance panels (Task 11) can deep-link.

- [ ] **Step 1: Read the full page and identify the three journey sections**

Read `app/how-it-works/page.tsx` end to end. Identify the section(s) covering: buying parts directly, the project/BOM/offers method (`Method1Flow`), and the cabin designer. If the cabin journey is missing entirely, add a section for it using the same section pattern as the others, copy from `t.guidance.cabin.*` steps plus a CTA to `/design-cabin`.

- [ ] **Step 2: Add anchors and in-page nav**

Give the three journey sections ids: `id="buy"`, `id="projects"`, `id="cabin"`, each with `className="scroll-mt-24"` (header is sticky). Under the hero, add a sticky-on-scroll journey nav:

```tsx
const journeys = [
  { id: "buy", icon: ShoppingCart, label: locale === "ar" ? "شراء القطع" : "Buy parts" },
  { id: "projects", icon: FileText, label: locale === "ar" ? "مشروع بقائمة احتياجات" : "Project with BOM" },
  { id: "cabin", icon: Boxes, label: locale === "ar" ? "تصميم كابينة" : "Design a cabin" },
];
```

```tsx
<div className="sticky top-16 z-30 border-b border-border bg-background/80 backdrop-blur-xl">
  <nav className="container mx-auto flex items-center gap-1 overflow-x-auto px-4 py-2 md:px-6">
    {journeys.map((j) => {
      const Icon = j.icon;
      return (
        <a
          key={j.id}
          href={`#${j.id}`}
          className="flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <Icon className="h-4 w-4" />
          {j.label}
        </a>
      );
    })}
  </nav>
</div>
```

Import `Boxes` from `lucide-react`.

- [ ] **Step 3: End each journey section with a CTA into the real flow**

Buy → `/items`, Projects → `/projects/new`, Cabin → `/design-cabin`. Use the existing Button patterns on the page (`variant="electric"` primary). If a section already has a CTA, keep it; just confirm the target route is right.

- [ ] **Step 4: Verify and commit**

Browser: `/how-it-works#projects` and `#cabin` scroll to the right sections without hiding the heading under the sticky header; journey nav works in AR (RTL scroll); dark mode clean.

```bash
cd frontend-client && npx tsc --noEmit
git add app/how-it-works/page.tsx
git commit -m "feat(client): how-it-works journey anchors, in-page nav, and flow CTAs"
```

---

### Task 11: Apply guidance to Projects, Cabin Designer, Checkout

**Files:**
- Modify: `frontend-client/app/projects/page.tsx`
- Modify: `frontend-client/app/projects/new/page.tsx`
- Modify: `frontend-client/app/projects/[id]/page.tsx` (and/or `components/projects/BOMTable.tsx`, `components/projects/OfferList.tsx` — wherever the BOM/offers UI lives)
- Modify: `frontend-client/app/design-cabin/configure/page.tsx`
- Modify: `frontend-client/app/design-cabin/manufacturer/page.tsx`
- Modify: `frontend-client/app/design-cabin/review/page.tsx`
- Modify: `frontend-client/app/checkout/page.tsx`

**Flows must NOT be restructured — guidance is additive only.**

- [ ] **Step 1: Projects list + new project**

At the top of the main content (under the page header) on `/projects` and `/projects/new`:

```tsx
import { GuidancePanel } from "@/components/ui/guidance-panel";
// in JSX:
<GuidancePanel
  storageKey="projects"
  title={t.guidance.projects.title}
  steps={[
    t.guidance.projects.step1,
    t.guidance.projects.step2,
    t.guidance.projects.step3,
    t.guidance.projects.step4,
    t.guidance.projects.step5,
  ]}
  learnMoreHref="/how-it-works#projects"
  className="mb-6"
/>
```

- [ ] **Step 2: Project detail — BOM + offers hints**

In the BOM editing UI: `StepHint` with `t.guidance.bom.addTip` above the add-part control, and `InfoTip` with `t.guidance.bom.quantityTip` next to the quantity column header / field label. In the offers UI: `StepHint` with `t.guidance.bom.offersTip` above the offers list (also render it when the list is empty — that's when users are most confused).

- [ ] **Step 3: Cabin designer (3 pages)**

`/design-cabin/configure`: `GuidancePanel` (`storageKey="cabin"`, title `t.guidance.cabin.title`, steps `step1..step4`, `learnMoreHref="/how-it-works#cabin"`) at the top; `InfoTip` with `t.guidance.cabin.dimensionsTip` next to the dimensions field labels; `StepHint` with `t.guidance.cabin.materialsTip` above the material palette.
`/design-cabin/manufacturer`: `StepHint` with `t.guidance.cabin.manufacturerTip` above the manufacturer list.
`/design-cabin/review`: no panel (it's the final confirm — keep it calm).

- [ ] **Step 4: Checkout**

`GuidancePanel` (`storageKey="checkout"`, title `t.guidance.checkout.title`, steps `step1..step4`, no learnMoreHref) at the top of `/checkout`.

- [ ] **Step 5: Verify and commit**

Browser walk: each page shows its panel; collapse one, reload — it stays collapsed; tooltips open on hover AND on tap/focus at 390px; everything correct in AR (numbers, RTL alignment); zero console errors.

```bash
cd frontend-client && npx tsc --noEmit
git add app/projects app/design-cabin app/checkout components/projects
git commit -m "feat(client): in-context guidance on projects, cabin designer, and checkout"
```

---

### Task 12: Final QA gate

**Files:** none new (fixes only, if found).

- [ ] **Step 1: Clean build + lint**

```bash
cd frontend-client && npm run build && npm run lint
```
Expected: both pass with zero errors. Fix anything that fails before proceeding.

- [ ] **Step 2: Full route re-sweep**

Repeat the Task 1 route list (logged out + logged in) once, EN + AR, with the console panel open: requirement is **zero console errors on every route**. Spot-check dark mode and 390px on: home, items, project detail, cabin configure, checkout, how-it-works, about.

- [ ] **Step 3: i18n completeness check**

```bash
cd frontend-client && npx tsc --noEmit
```
plus visual: in AR mode, no English leaks on touched pages (and vice versa).

- [ ] **Step 4: Update audit doc and commit**

Mark every finding in `docs/superpowers/audits/2026-06-10-client-audit.md` as `✅ fixed (commit <sha>)` or `deferred (reason)`. There must be no unexplained open P0/P1.

```bash
git add docs/superpowers/audits/2026-06-10-client-audit.md
git commit -m "docs(audit): mark client audit findings resolved"
```

---

## Self-review notes

- Spec coverage: Phase 1→Task 1, fixes→Task 2, header/footer→Tasks 5–6, hero/widgets→Tasks 7–8, about→Task 9 (+i18n Task 3), how-it-works→Task 10, guidance→Tasks 4+11, QA→Task 12. Footer "payment-trust marks" from the spec is intentionally satisfied by the existing verified-suppliers badge + trust strip (no fake card logos).
- Task ordering puts i18n (Task 3) before all consumers (Tasks 5–11). Header ships before `/about` exists (Task 9) — momentary dead link inside one plan execution, called out in Task 5.
- Type-consistency: `GuidancePanel` props (`storageKey/title/steps/learnMoreHref/className`) match all Task 11 usages; `t.guidance.*` / `t.about.*` / `t.nav.about` / `t.nav.company` / `t.footer.marketplace` / `t.footer.company` / `t.home.welcome.*` / `t.home.hero2.*` keys defined in Task 3 match all usages in Tasks 5–11.
