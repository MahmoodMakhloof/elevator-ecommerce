# Montra Marketplace Client — Professional Polish Pass (Design)

**Date:** 2026-06-10
**Scope:** `frontend-client` (Montra Marketplace, montralift.com)
**Status:** Approved by user (all sections) on 2026-06-10

## Goal

A professional, error-free, easy-to-use marketplace for elevator customers (procurement
engineers, contractors, maintenance companies in Gulf/Egypt). This pass covers:

1. Full page-by-page quality audit and fixes.
2. Header / home hero / footer / home-widget redesign.
3. How-it-works restructure + new About page.
4. In-context guidance (notes & instructions) on the Projects/BOM and Cabin Designer
   flows — **flows stay structurally unchanged; guidance is additive**.

All new content ships **bilingual (Arabic + English)** through the existing
`lib/i18n/translations.ts` system, RTL-correct, light + dark mode, and must follow
`MONTRA_DESIGN_SYSTEM.md` (v2 "Elevated Premium Industrial") and the root
`MONTRA_REDESIGN_CONTRACT.md`.

## Decisions made with the user

| Decision | Choice |
|---|---|
| Overall driver | Full pass: visual + content/messaging + UX guidance |
| Flows to ease | Projects/BOM and Cabin Designer — **add notes/instructions, do not restructure flows** |
| About content | Claude drafts professional content; user adjusts facts later |
| Languages | AR + EN from day one |
| Audit depth | Full page-by-page browser audit, then fix everything found |
| Hero strategy | **Adaptive hero** — tall marketing hero for visitors, compact band for logged-in customers |
| Guidance pattern | **Reusable guidance components** (no interactive tour library) |

## Phases

### Phase 1 — Audit (drives everything else)
Open every client route in the browser (logged out and logged in, AR and EN, light and
dark) and record: console errors, broken links/dead ends, untranslated strings, missing
loading/empty/error states, mobile overflow, dark-mode regressions. Output: a categorized
fix-list. Routes: `/`, `/items`, `/items/[id]`, `/categories`, `/cart`, `/checkout`,
`/checkout/complete`, `/payment/*`, `/orders`, `/orders/[id]`, `/projects`,
`/projects/new`, `/projects/[id]`, `/project-orders`, `/project-orders/[id]`,
`/design-cabin`, `/design-cabin/configure`, `/design-cabin/manufacturer`,
`/design-cabin/review`, `/cabin-orders`, `/cabin-orders/[id]`, `/favorites`, `/returns`,
`/returns/new`, `/returns/[id]`, `/support`, `/support/new`, `/support/[id]`,
`/invoice/[id]`, `/profile`, `/login`, `/register`, `/how-it-works`.

### Phase 2 — Shell (Header + Footer)

**Header** (`components/layout/Header.tsx`, refine not rebuild):
- Add **About** link; group "How it works / About" so desktop nav stays uncluttered.
- Add an **always-available search field**: visible input on desktop, icon-expanding on
  mobile. Submits to the items listing with query.
- Mobile menu becomes a full-height sheet with grouped sections (Shop / My work /
  Company) instead of a flat list.
- Keep: active-nav animation, theme toggle, language switcher, cart/favorites badges,
  user dropdown.

**Footer** (`components/layout/Footer.tsx`, rebuild):
- 4 columns: Brand + mission line · Marketplace (items, categories, design cabin,
  projects) · Company (About, How it works, Support) · Contact + language/theme.
- Bottom bar: © Montra, payment-trust marks, locale. Bilingual, RTL-correct.

### Phase 3 — Home (`components/home/HomeContent.tsx`)

**Adaptive hero:**
- *Logged out:* deep-navy `bg-ink` hero — headline ("Elevator parts, projects &
  cabins — one trusted marketplace" AR/EN), subline, search bar, three entry cards
  (Shop Parts / Start a Project / Design Your Cabin), trust strip (verified suppliers ·
  secure payment · Gulf/Egypt focus).
- *Logged in:* compact band — greeting by name, search, quick links (My Orders / My
  Projects / Design Cabin); products begin immediately below.

**Widgets:** keep existing sections (banners carousel, categories, featured products,
etc.) but tighten: consistent `SectionHeader` usage, real empty states, skeleton
loading, "view all" links on every section.

### Phase 4 — Content pages

**How-it-works** (`app/how-it-works/page.tsx`, restructure):
- Organized around the three customer journeys: ① Buy parts, ② Project with BOM +
  supplier offers, ③ Design a cabin.
- Each journey: numbered visual steps, "what you need", "what happens next", FAQ block,
  CTA into the real flow.
- Sections get stable anchors (e.g. `#projects`, `#cabin`) so guidance components can
  deep-link to them. This page is the canonical user manual.

**About** (new `app/about/page.tsx`):
- Drafted content: Montra story (parent brand → marketplace sub-brand), mission, what
  buyers get / what suppliers get, values (trust, engineering quality, regional focus),
  stats band (wired to real API numbers where available, otherwise editorial), contact
  CTA. Same ink-hero + sectioned layout as how-it-works.

### Phase 5 — Guidance layer

Three reusable bilingual primitives in `components/ui/`:

| Component | Purpose | Behavior |
|---|---|---|
| `GuidancePanel` | "ⓘ How this works" numbered steps at top of complex pages | Collapsible; collapsed state remembered per-page in localStorage; links to the matching how-it-works anchor |
| `StepHint` | One-line contextual tip under a section title | Static, quiet `text-muted-foreground` styling |
| `InfoTip` | Tooltip for technical fields (BOM quantity, cabin dimensions, etc.) | Hover on desktop, tap on mobile; accessible |

Applied to: `/projects`, `/projects/new`, project detail (BOM tab + offers tab),
`/design-cabin/configure`, `/design-cabin/manufacturer`, `/design-cabin/review`, and
`/checkout`. Flow logic and step order are not changed.

### Phase 6 — Final QA

- `npm run build` clean for frontend-client; existing test suites pass.
- Re-verify every route in browser: zero console errors, both languages, light + dark,
  mobile + desktop widths.

## Error handling & states

Every touched page must have explicit loading (skeleton), empty (empty-state component
with CTA), and error (error-state with retry) presentations. No raw API errors shown to
customers; messages are translated.

## Testing

- Existing frontend test/build pipeline must stay green.
- Audit findings each get a fix verified in the browser before being marked done.
- i18n completeness check: no English fallback strings rendered in AR mode on touched
  pages (and vice versa).

## Out of scope

- Backend/API changes (except trivially reading existing endpoints for stats).
- Restructuring the Projects/BOM or Cabin Designer step order.
- Admin, supplier, and manufacturer frontends.
- Interactive tour libraries.
