# Admin Dashboard Redesign — Sub-project 1: Foundation

**Date:** 2026-10-05
**App:** `frontend-admin` (Next 16.3.6, React 19.2.8, Tailwind v4, shadcn new-york on Radix)
**Status:** Design approved in chat; spec pending review

## Context

The trader portal (`frontend-trader`) was rebuilt in September 2026 on the Montra
"Elevated Premium Industrial" identity: ported tokens, a real shell, and a
`components/portal` primitive kit. The admin dashboard never got that treatment.
An audit on 2026-10-05 found:

- Stock shadcn neutral tokens — no brand colour; primary is near-black.
- 797 raw Tailwind palette classes, 29 hex literals in charts, 12 private status-colour maps.
- No PageHeader / EmptyState / ErrorState / ConfirmDialog / responsive table; 13 different h1 styles.
- 17 `confirm()` + 2 `prompt()` calls; errors are toast-only (327 `toast.error`, 4 pages with inline error/retry).
- Dark tokens and 24 files of `dark:` classes, but no toggle.
- A 607-LOC layout holding a ~45-item flat nav, duplicated for mobile; no topbar; odd ordering.
- Wide tables only scroll sideways on mobile; 21 physical-direction (`ml/mr/left/right`) RTL leaks.

### The whole programme (four sub-projects, each with its own spec → plan → build)

1. **Foundation** — this spec.
2. **Simple pages** — move ~50 list/form pages onto the foundation.
3. **Heavy workflows** — redesign the core screens, in this order: orders & money,
   cabins, projects & BOM, catalog & traders. The giant files get split up.
4. **Power tools** — global data search, saved filters, unified bulk actions (may need backend).

## Decisions (made with the owner)

| Question | Decision |
|---|---|
| Language | **Arabic only.** No i18n framework. Copy unified through a glossary. |
| Depth | **Full flow redesign** across the programme; this spec is the foundation only. |
| Dark mode | **Yes**, with a toggle, same mechanism as the trader portal. |
| Sharing with trader | **Copy** tokens and primitives into the admin app (no shared package; no build/CI/Docker changes). |
| Priorities | All four workflow areas, in the order listed above. |

## Goals

- The admin looks and behaves like the same product as the trader portal and the storefront.
- Every page after this work has one way to show a header, a status, a table, a loading,
  error and empty state, a confirmation, money and dates.
- Navigation scales to ~50 destinations: grouped, searchable (Cmd+K), with breadcrumbs.
- Dark mode works everywhere that uses tokens.
- Three pilot pages prove the kit before sub-project 2 rolls it out.

## Non-goals

- Migrating the other 66 pages (sub-projects 2 and 3).
- Data search, saved filters, bulk-action framework (sub-project 4).
- Any backend or API change. Any change to `frontend-trader` or `frontend-client`.
- English UI.

## Design

### 1. Tokens and theme

- Replace `frontend-admin/app/globals.css` with the trader portal's `globals.css`, 1:1:
  HSL-channel tokens in `:root` / `.dark`, mapped through `@theme inline`; primary indigo
  `224 62% 40%`, electric `213 94% 55%` (one main CTA per page, focus rings); semantic
  `success / warning / destructive / info` each with a `-soft` background; `danger*` aliases;
  `chart-1..5`; radius scale (10px default, md 12px for cards/dialogs); shadow scale; utilities
  (`.skeleton`, `.numeric`, `.surface-card`, `.hover-lift`, `.bg-engineered-grid`, `.no-print`);
  reduced-motion support; `overflow-x: clip` on html/body.
- Header comment names the source file so the two copies can be kept in sync by hand.
- Fonts stay as they are (Tajawal primary, Inter fallback via `next/font`) — already the same pairing.
- **Dark mode:** class-based (`@custom-variant dark`). Copy `lib/theme-constants.ts`
  (`THEME_INIT_SCRIPT`, inlined in `<head>` before paint, so there's no flash), `lib/theme.ts`
  (hook), and `ThemeToggle`. The localStorage key is `montra-admin-theme`, kept separate from the
  trader's key. Default follows the system.
- **Charts:** a `lib/chart-colors.ts` exposes `var(--chart-n)` values. Later pages replace their hex
  literals with these. The pilot dashboard home uses it.

### 2. UI kit (`components/ui`)

Bring the admin `components/ui` up to the trader kit, keeping every prop the admin already
uses so no existing page breaks:

- `button.tsx`: trader variants (`default | electric | secondary | outline | ghost | link |
  destructive | success`) and sizes (`sm | default | lg | xl | icon | icon-sm | icon-lg`).
  Existing admin variant names must still compile.
- `badge`, `card`, `dialog`, `alert-dialog`, `input`, `textarea`, `label`, `select`, `tabs`,
  `table`, `skeleton`: take the trader styling and keep the admin APIs. Admin-only components
  (`checkbox`, `switch`, `brand-select`, `category-select`, `main-sub-category-select`) are
  restyled with tokens only.
- New: `dropdown-menu` (user menu, row actions) and `tooltip` (icon-only buttons). These add the
  `@radix-ui/react-dropdown-menu` and `@radix-ui/react-tooltip` dependencies.
- Command palette: add `cmdk` (built on Radix Dialog). It's the standard, accessible choice.

### 3. Shell

Replace the 607-LOC `app/dashboard/layout.tsx` with a thin layout composed of focused components
in `components/shell/`:

| File | Responsibility |
|---|---|
| `nav-config.ts` | **Single source of truth** for every destination: `{ key, label, href, icon, group, keywords?, superAdminOnly?, children? }`, plus `NAV_GROUPS`, `getNavigation(isSuperAdmin)`, `isNavItemActive(pathname, search, item)`, `resolveBreadcrumbs(pathname)`. |
| `Sidebar.tsx` | Desktop sidebar: sticky, `w-64`, `bg-card`, `border-e`, hidden below `lg`. Brand block (MontraMark + "Montra" wordmark + "لوحة الإدارة"). Collapsible groups; their open/closed state persists in localStorage (`montra-admin-nav`); the group holding the active page is always open. Scrolls independently. |
| `MobileNav.tsx` | Below `lg`: the **same** `Sidebar` content inside a Radix Dialog drawer sliding from the start side. It closes on navigation. (Replaces the duplicated mobile menu.) |
| `Topbar.tsx` | Sticky, h-16, `bg-card/95` with backdrop blur. Start side: mobile menu button + `Breadcrumbs`. End side: search trigger (shows `⌘K` / `Ctrl K`), `ThemeToggle`, `NotificationBell` (existing logic moved, the `-right-1` RTL leak fixed), `UserMenu`. |
| `Breadcrumbs.tsx` | Built from `resolveBreadcrumbs`: group → page → detail ("تفاصيل" for dynamic `[id]` segments). Collapses to just the current page on mobile. |
| `UserMenu.tsx` | Dropdown: avatar initial, name and `<bdi dir="ltr">` email, "حسابات المسؤولين" (superadmin), theme, logout. |
| `CommandPalette.tsx` | Cmd/Ctrl+K and `/` open it. Sections: **Recent** (last 6 visited pages, localStorage `montra-admin-recent`), **Pages** (every nav entry including settings tabs, matched on Arabic label + keywords, Arabic-normalised: أ/إ/آ→ا, ة→ه, ى→ي, diacritics stripped), **Quick actions** (صنف جديد, تاجر جديد, بانر جديد, مقال جديد, قالب قائمة مواد جديد, مصنع كبائن جديد). Frontend-only; data search is sub-project 4. |
| `SkipLink` | "تخطَّ إلى المحتوى" → `#main`. |

Main content: `<main id="main">` with `max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6`. The admin
is denser than the trader portal, so it gets a wider max than `max-w-7xl`.

Auth gate behaviour (redirect when not authenticated / not admin) moves unchanged into a small
`AdminGate` component. Its logic is not altered.

#### Navigation groups

Every existing destination is kept. Only the grouping and order change.

| Group | Entries (href under `/dashboard`) |
|---|---|
| الرئيسية | لوحة التحكم (`/`), التحليلات (`/analytics`), سجل النشاط (`/activity`) |
| العمليات | الطلبات (`/orders`), عربون طلبات الأصناف (`/order-deposits`), المرتجعات (`/returns`), طلبات الخدمة (`/service-requests`), عقود الصيانة (`/maintenance`), الدعم (`/support`) |
| الكبائن | طلبات الكبائن (`/cabin-orders`), عربون الكبائن (`/cabin-orders/deposits`), كتالوج الكبائن (`/cabin-catalog`), مصانع الكبائن (`/cabin-manufacturers`) |
| المشاريع | المشاريع (`/projects`), مؤشرات المخاطر (`/projects/signals`), قوالب قوائم المواد (`/bom-patterns`), تغطية قوائم المواد (`/bom-patterns/coverage`) |
| الكتالوج | الأصناف (`/items`), طلبات إضافة الأصناف (`/item-requests`), مراجعة الأسعار (`/listings/pending-review`), المخزون (`/stock`), التصنيفات (`/categories`), العلامات التجارية (`/brands`) |
| المالية | سجلات العمولات (`/commissions`), دفتر العمولات (`/commissions/ledger`), الفواتير (`/invoices`), مستحقات الموردين (`/commissions/supplier-payouts`), أرصدة التجار (`/financial/traders`), محافظ العملاء (`/wallet`) |
| الحسابات | التجار (`/traders`), المستخدمون (`/users`), حسابات المسؤولين (`/admins`, superadmin) |
| المحتوى | البانرات (`/banners`), المدونة (`/blogs`), تصنيفات المقالات (`/blog-categories`), تقييمات العملاء (`/reviews`), مشاريع نفذناها (`/completed-projects`), المناطق (`/sections`) |
| النظام | واتساب (`/whatsapp`), الإشعارات (`/notifications`), تغطية المحافظات (`/service-coverage`), الإعدادات (`/settings`), منطقة الخطر (`/danger-zone`, superadmin-only exactly as today) |

The settings tabs (`?tab=contact|company|pricing|deposits|shipping|services|system`) leave the
sidebar. They're reachable from the settings page tabs, the palette and breadcrumbs. Every
`superAdminOnly` flag in today's nav keeps the same value.

### 4. Admin primitive kit (`components/admin/`, barrel `index.ts`)

Copied from `frontend-trader/components/portal`. The `useI18n()` / `t()` calls are replaced with
fixed Arabic strings or props. Status labels come from the existing `lib/i18n` enum label map.

| Primitive | Notes |
|---|---|
| `PageHeader` | `title`, `description?`, `actions?`, `backHref?`, `meta?` (badges/IDs). One h1 style for the whole app. Breadcrumbs live in the topbar, not here. |
| `Section` | Titled card section with optional actions. |
| `StatCard` | Label, value, optional delta/tone, icon, `href?` (whole card is a link). |
| `ResponsiveTable<T>` | Columns `{ key, header, cell, align?, className?, mobile?: "title" \| "subtitle" \| "meta" \| "hidden" }`. Table at `md+`, stacked cards below. Supports `onRowClick`/`rowHref`, `rowActions`, sticky header, `loading` (skeleton rows), `empty`, `error` slots. |
| `Pagination` | **New.** Page/limit controls matching the backend's `{ page, limit, total }` shape; "عرض 1–20 من 340". |
| `FilterTabs`, `SegmentedControl`, `SearchInput` | `SearchInput` is debounced (300ms) and has a clear button. |
| `StatusBadge` + `tone.ts` | `Tone = neutral \| primary \| success \| warning \| danger \| info`. `lib/status-tones.ts` maps every backend status enum the admin shows to a tone. It replaces the 12 private colour maps as pages migrate. Rule: success = done/paid; warning = **needs admin action**; info = in progress; danger = failed/rejected/overdue; neutral = cancelled/closed. |
| `EmptyState` | Icon, title, description, optional action. |
| `ErrorState` | Message plus a **retry** button (`onRetry`). Used whenever a page's primary fetch fails, instead of a toast-only failure. |
| `LoadingState` | Variants `list \| table \| detail \| cards \| page`, built on `.skeleton`. |
| `ConfirmDialog` + `useConfirm()` | Promise API: `await confirm({ title, description, confirmLabel, tone: "danger" })`. Drop-in replacement for `confirm()`. |
| `usePrompt()` | **New.** Promise API around a dialog with one input (label, validation, required). Replaces `prompt()`. |
| `Money` | EGP via `Intl.NumberFormat("ar-EG")`; `signed` and `colored` options; `.numeric`. |
| `DateText` | `with-time` and `relative` options; `ar-EG`; full timestamp on `title`. |
| `InfoList` / `InfoRow` | Label/value pairs for detail pages. |

A `lib/useAsync.ts` hook (`{ data, error, loading, reload }`), modelled on the trader portal's
`use-load.ts`, gives pages one consistent fetch → loading/error/retry shape without adding a
data-fetching library.

Route-level files: `app/dashboard/loading.tsx` (`LoadingState variant="page"`) and
`app/dashboard/error.tsx` (`ErrorState` with `reset`).

### 5. Written rules

- `frontend-admin/ADMIN_DESIGN_SYSTEM.md`: tokens and when to use each (electric = one per page);
  the primitive catalogue with usage; status-tone rules; banned patterns (raw palette classes, hex,
  `confirm()/prompt()/alert()`, physical `ml/mr/left/right/text-left/right`, raw `<select>`,
  `<table>` and `<button>` where a kit component exists, page-specific status maps); and the
  page anatomy (`PageHeader` → filters → content → pagination).
- `frontend-admin/GLOSSARY.md`: one term per concept (الأصناف not المنتجات; التجار / الموردون /
  مصانع الكبائن distinction; عربون; مستحقات; عرض سعر), professional Egyptian Arabic tone, number
  and date formats, and button verbs (حفظ, إلغاء, حذف, تأكيد).
- Remove the leftover `*.page.tsx.backup` files and stray `.DS_Store` files in `frontend-admin/app`.

### 6. Pilot pages

Each pilot is rebuilt on the kit. Its API calls and behaviour stay the same.

1. **`/dashboard` (home):** a real operational overview. A KPI `StatCard` row; an **"تحتاج إجراء"**
   (needs action) panel that links to the queues the admin already has endpoints for (pending
   price reviews, item requests, open returns, pending deposits, open support tickets), using
   counts from existing endpoints only; recent orders in a `ResponsiveTable`; charts on `chart-*`
   tokens. If a count has no existing endpoint, its tile is left out. No new APIs.
2. **`/dashboard/orders`:** `PageHeader`, `FilterTabs` by status, `SearchInput`,
   `ResponsiveTable` with `StatusBadge`, `Money`, `DateText`, `Pagination`, and
   empty/error/loading states. The raw `<select>` is replaced.
3. **`/dashboard/items`:** same anatomy. The existing `ItemsTable`, `BulkActionBar` and
   `ImportDialog` behaviour is kept. `confirm()` becomes `useConfirm()`. The h1 changes from
   "المنتجات" to "الأصناف".

## Testing and verification

- **Unit tests** (existing `tsx --test lib/*/__tests__/*.test.ts` runner):
  - `nav-config`: every `href` is unique; every `app/dashboard/**/page.tsx` route (except
    redirect stubs and dynamic/detail routes) appears in the nav; `superAdminOnly` entries are
    hidden for non-superadmins; `isNavItemActive` handles nested routes (`/cabin-orders/deposits`
    must not light up "طلبات الكبائن") and `?tab=`; `resolveBreadcrumbs` covers static, nested and
    `[id]` paths.
  - Arabic search normalisation and palette ranking.
  - `status-tones`: every status enum value in `lib/i18n` has a tone (exhaustiveness).
- **Static checks:** `tsc --noEmit`, `npm run lint`, `next build` for `frontend-admin`, all clean.
- **Real browser** (admin running locally on :3003 against the local backend): the three pilots +
  shell at 375px and 1440px, light and dark, with screenshots; keyboard check (skip link, palette
  open/close/navigate, drawer focus trap, Esc); console free of errors; no horizontal page scroll.
- A regression sweep: open every nav destination once to confirm nothing crashes after the token
  and UI-kit swap.

## Risks

| Risk | Mitigation |
|---|---|
| Swapping `components/ui` breaks un-migrated pages | Keep every existing prop/variant name; `tsc` + `next build` + the every-destination sweep. |
| Un-migrated pages look half-new | Expected: the token swap re-skins them immediately. Raw palette classes stay until sub-projects 2–3. |
| Dark mode exposes raw-palette pages (white cards in dark) | Acceptable during the transition. Pages with raw `bg-white`/`bg-gray-*` get a token fix where it's trivial; the rest is part of sub-projects 2–3. |
| Other sessions edit this worktree concurrently | Do the work in a dedicated git worktree on `feature/admin-foundation`; stage explicit paths only. |

## Delivery

A branch `feature/admin-foundation` in its own worktree. It merges to `master` after verification,
and deploys with the normal pipeline (frontend-only change).
