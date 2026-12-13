# Montra Admin — Design System Rules

Read this before building or migrating any page in `frontend-admin`. The admin is **Arabic-only, RTL**. Wording rules: `GLOSSARY.md`. This file is the **admin density profile** of the single design system `docs/MONTRA_DESIGN_SYSTEM.md` (tokens, type, radii, digits, naming); it only adds admin page rules and must not restate token values.

## 1. Source of truth

- Base tokens come from `packages/tokens/tokens.json` (built to `app/tokens.generated.css`, imported first by `app/globals.css`; see `docs/MONTRA_DESIGN_SYSTEM.md` section 2). `app/globals.css` keeps only the admin-specific tokens (`--qr-surface`, `--warning-text`, admin shadows) and the Tailwind theme mapping. Never edit the generated file.
- Building blocks live in `components/admin` (import from `@/components/admin`). Low-level controls stay in `components/ui`.
- Pure helpers: `lib/status/status-tones.ts`, `lib/format/format.ts`, `lib/chart-colors.ts`, `lib/use-async.ts`, `lib/theme/*`, `lib/nav/nav-config.ts`.

## 2. Colour tokens

Use a token through its Tailwind class (`bg-card`, `text-muted-foreground`, `border-border`, …). Never hex, never raw palette classes.

| Token | Use |
|---|---|
| `background` / `foreground` | Page background / default text |
| `card` / `card-foreground` | Cards, sections, table containers |
| `surface`, `surface-raised` | Recessed bands and table headers; one step above |
| `muted` / `muted-foreground` | Secondary text and quiet surfaces |
| `border`, `border-strong`, `input` | Hairlines; outlined buttons; input borders |
| `primary` (+ `-foreground`, `-hover`) | Brand and active state (active nav item, default button) |
| `accent` / `accent-foreground` | Soft primary tint (selected rows, icon wells) |
| `electric` (+ `-foreground`, `-hover`) | **At most one main CTA per page** (`<Button variant="electric">`), plus "new" markers |
| `ring` | Focus ring (already applied by kit components) |
| `success`, `warning`, `info`, `destructive` | Status meaning; text and solid fills (warning TEXT uses `warning-text`, below) |
| `success-soft`, `warning-soft`, `info-soft`, `destructive-soft` | Matching soft backgrounds for badges and alerts |
| `warning-text` | **Warning as text** (badges, alerts, amounts): `text-warning-text`. `--warning` is only 2.8:1 on `warning-soft` in light, so it stays for icons, fills, borders and charts; `warning-text` is 5.3:1 on `warning-soft` and 5.8:1 on `card` (dark: same value as `--warning`). `TONE_SOFT_CLASSES`, `TONE_TEXT_CLASSES` and `<Badge variant="warning">` already use it |
| `qr-surface` | The one **always-light surface**: white in both themes, for things that must sit on white to work (the WhatsApp QR code, uploaded logo previews). Never use it as a general card colour |
| `ink` / `ink-foreground` | Inverted bands (sidebar-style dark blocks) |
| `popover`, `secondary`, `scrim` | Menus/popovers, secondary buttons, modal backdrop |
| `chart-1` … `chart-5` | Chart series, only via `CHART_COLORS` |

Charts:

```tsx
import { CHART_COLORS, CHART_GRID, CHART_AXIS } from "@/lib/chart-colors";
// CHART_COLORS[i] -> "hsl(var(--primary))", electric, success, warning, muted-foreground
<CartesianGrid stroke={CHART_GRID} />
<Bar dataKey="total" fill={CHART_COLORS[0]} />
```

## 3. Status colours

`lib/status/status-tones.ts` maps every backend status to one tone. Always render with `<StatusBadge status={x.status} />`; it picks the Arabic label (`arabicLabel`) and the tone.

| Tone | Meaning | Examples |
|---|---|---|
| `success` | Done / paid / approved / live | `PAID`, `DELIVERED`, `APPROVED`, `ACTIVE` |
| `warning` | **Needs admin action** (pending, receipt submitted, under review) | `PENDING`, `RECEIPT_SUBMITTED`, `UNDER_REVIEW`, `OPEN` |
| `info` | In progress, informational | `PROCESSING`, `SHIPPED`, `SCHEDULED`, `QUOTED` |
| `danger` | Failed / rejected / overdue / blocked | `FAILED`, `REJECTED`, `OVERDUE`, `BLOCKED` |
| `neutral` | Cancelled / closed / archived / n-a (also unknown values) | `CANCELLED`, `CLOSED`, `DRAFT`, `VOID` |

- A new backend status goes into `STATUS_TONES` (and the Arabic label into `lib/i18n`), never into a page.
- Overrides exist (`label`, `tone`, `dot` props) for rare cases; prefer fixing the map.
- When a status means something different on one page only, keep the global map and pass a page-local override: `const ORDER_STATUS_TONES = { CONFIRMED: "info" }` → `<StatusBadge status={s} tone={ORDER_STATUS_TONES[s]} />` (see `app/dashboard/orders/page.tsx`).
- `getStatusTone(status)`, `TONE_SOFT_CLASSES`, `TONE_TEXT_CLASSES` and `Tone` are re-exported from `@/components/admin` for custom tiles.
- `<Badge>` (`components/ui`) is for tags that are not backend statuses. Variants: `neutral | primary | success | warning | danger | info | outline` (legacy `default | secondary | destructive` still work).

## 4. Page anatomy

Top to bottom: `PageHeader` (title, description, actions) → filters (`FilterTabs`, `SearchInput`, `Select`) → content (`ResponsiveTable` or `Section`/cards) → `Pagination`.

- Loading: `LoadingState` shaped like the final layout (never a full-page spinner).
- Main fetch failed: `ErrorState` with `onRetry` (never a toast alone) — but only when there is nothing to show (`error && !data`).
- Toast-once rule: when a reload fails while rows are still on screen (`error && data`), keep the rows and toast once from a `useEffect` on `[error]`; never swap the list for `ErrorState`. A failed filter/search/page change clears `data`, so it falls into `ErrorState`.
- Refreshing: `useAsync` returns `refreshing` (loading with rows on screen). Wrap the list in `aria-busy={refreshing}` + `opacity-60 transition-opacity`, and disable row actions while it is true.
- No rows: `EmptyState` with a helpful `action`.
- Layout rule R5: `ResponsiveTable` only renders the table/cards (and `empty` when `data` is empty); the page composes `LoadingState` / `ErrorState` / `EmptyState` around it.

```tsx
"use client";

import { useEffect, useState } from "react";
import { RotateCcw } from "lucide-react";
import { toast } from "react-hot-toast";
import { apiClient } from "@/lib/api/client";
import { useAsync } from "@/lib/use-async";
import { cn } from "@/lib/utils";
import {
  PageHeader, FilterTabs, SearchInput, ResponsiveTable, Pagination,
  LoadingState, ErrorState, EmptyState, StatusBadge, Money, DateText,
} from "@/components/admin";

const PAGE_SIZE = 20;

export default function ReturnsPage() {
  const [status, setStatus] = useState("ALL");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const { data, error, loading, refreshing, reload } = useAsync(
    () => apiClient.getAdminReturns({ status: status === "ALL" ? undefined : status, page, limit: PAGE_SIZE }),
    [status, page],
  );

  // Toast once when a reload fails over rows already on screen.
  useEffect(() => {
    if (error && data) toast.error("تعذّر تحديث القائمة");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error]);
  const rows = (data?.data ?? []).filter((r) => !search || String(r.id).includes(search));

  return (
    <div>
      <PageHeader title="المرتجعات" description="مراجعة طلبات الاسترجاع واعتمادها" />
      <div className="mb-4 flex flex-col gap-3">
        <FilterTabs
          value={status}
          onChange={(v) => { setStatus(v); setPage(1); }}
          ariaLabel="تصفية المرتجعات"
          options={[
            { value: "ALL", label: "الكل" },
            { value: "REQUESTED", label: "بانتظار المراجعة" },
            { value: "COMPLETED", label: "مكتمل" },
          ]}
        />
        <SearchInput value={search} onChange={setSearch} debounceMs={300} placeholder="ابحث برقم المرتجع…" />
      </div>

      {loading && !data ? (
        <LoadingState variant="table" />
      ) : error && !data ? (
        <ErrorState error={error} onRetry={reload} />
      ) : (
        <div aria-busy={refreshing} className={cn("transition-opacity", refreshing && "opacity-60")}>
          <ResponsiveTable
            data={rows}
            getRowKey={(r) => r.id}
            rowHref={(r) => `/dashboard/returns/${r.id}`}
            empty={<EmptyState icon={<RotateCcw />} title="لا توجد مرتجعات" description="ستظهر طلبات الاسترجاع هنا فور وصولها." />}
            columns={[
              { key: "id", header: "رقم المرتجع", cell: (r) => r.id, mobile: "title" },
              { key: "status", header: "الحالة", cell: (r) => <StatusBadge status={r.status} />, mobile: "badge" },
              { key: "date", header: "التاريخ", cell: (r) => <DateText value={r.createdAt} /> },
              { key: "amount", header: "المبلغ", cell: (r) => <Money amount={r.refundAmount} />, className: "text-end" },
            ]}
          />
          <Pagination className="mt-4" page={page} pageSize={PAGE_SIZE} total={data?.total ?? 0} onPageChange={setPage} />
        </div>
      )}
    </div>
  );
}
```

`useAsync(fn, deps)` returns `{ data, error, loading, reload, setData }`; the effect re-runs when `deps` change and stale responses are dropped. `loading` is `true` again on every reload, so test `loading && !data` to keep the previous rows while filtering. `apiClient.getAdminReturns` is the real paginated call used here; swap in your page's method.

## 5. Primitive catalogue (`@/components/admin`)

| Export | Purpose | Key props |
|---|---|---|
| `PageHeader` | Page `<h1>`, description, actions | `title`, `description`, `actions`, `backHref`, `backLabel`, `meta` |
| `Section` | Card with header row for detail pages | `title`, `description`, `icon`, `actions`, `flush` |
| `StatCard` | KPI tile | `label`, `value`, `hint`, `icon`, `tone`, `emphasis`, `href`, `loading` |
| `EmptyState` | No-rows block | `icon`, `title`, `description`, `action`, `compact` |
| `ErrorState` | Failed load | `error`, `title`, `description`, `onRetry`, `compact` |
| `LoadingState` | Skeletons | `variant` (`list` default, `table`, `detail`, `cards`, `page`), `count` |
| `StatusBadge` | Backend status pill | `status`, `label`, `tone`, `dot` |
| `Money` | Whole-pound EGP (except reconciliation/exact-amount figures: `decimals={2}`) | `amount`, `signed`, `colored`, `decimals` |
| `DateText` | Date in `<time>` | `value`, `withTime`, `relative`, `fallback` |
| `FilterTabs` / `SegmentedControl` | Status filter row / pill group | `value`, `onChange`, `options` (`{value,label,count?}`), `ariaLabel`, `variant` |
| `SearchInput` | Search with clear button | `value`, `onChange(string)`, `debounceMs` |
| `ResponsiveTable` | Table on md+, cards below | `data`, `columns`, `getRowKey`, `rowHref`, `onRowClick`, `renderMobileCard`, `empty` |
| `Pagination` | "عرض ١–٢٠ من ٣٤٠" + prev/next | `page` (1-based), `pageSize`, `total`, `onPageChange`, `onPageSizeChange` |
| `ConfirmDialog` / `useConfirm` | Replace `confirm()` | see below |
| `usePrompt` | Replace `prompt()` | see below |
| `InfoRow` / `InfoList` | Label/value lines in detail sections | `label`, `value`, `icon`, `copyable`, `ltr`, `stacked` |
| `TONE_SOFT_CLASSES`, `TONE_TEXT_CLASSES`, `getStatusTone`, `Tone` | Tone helpers | — |

`ResponsiveTable` column: `{ key, header, cell(row), className?, mobile?: "title" | "subtitle" | "badge" | "field" | "hidden" }` (`field` is the default; `hidden` = desktop only). Use `className: "text-end"` on money columns.

```tsx
// Section + InfoList
<Section title="بيانات العميل" icon={<User />}>
  <InfoList>
    <InfoRow label="الاسم" value={user.name} />
    <InfoRow label="البريد الإلكتروني" value={user.email} ltr copyable />
  </InfoList>
</Section>

// StatCard
<StatCard label="مستحقات معلقة" value={<Money amount={total} />} icon={<Wallet />} tone="warning" emphasis />
```

**`useConfirm`** returns `{ confirm, confirmDialog }`. Render `{confirmDialog}` once in the component.

```tsx
const { confirm, confirmDialog } = useConfirm();

async function remove(item: { id: string }) {
  const { confirmed } = await confirm({
    title: "حذف الصنف؟",
    description: "لن تتمكن من التراجع عن هذا الإجراء.",
    confirmLabel: "حذف",
    tone: "destructive",
  });
  if (!confirmed) return;
  // run the action here (the dialog is already closed) and toast the result
}

// reason: confirm({ title: "رفض الإيصال؟", withReason: true, reasonRequired: true }) -> { confirmed, reason }
return <>{/* page */}{confirmDialog}</>;
```

To keep the spinner and error inside the dialog, use `<ConfirmDialog open onOpenChange onConfirm={async (reason) => { await … }} />` directly; it closes only on success and shows `arabicErrorMessage` on failure.

**`usePrompt`** returns `{ prompt, dialog }`; `prompt(opts)` resolves the trimmed string, or `null` on cancel.

```tsx
const { prompt, dialog } = usePrompt();
const reason = await prompt({ title: "رفض الإيصال", label: "سبب الرفض", required: true, multiline: true });
if (reason === null) return;
return <>{/* page */}{dialog}</>;
```

Options: `title`, `label` (required), `description`, `placeholder`, `defaultValue`, `confirmLabel`, `required`, `requiredMessage` (default "هذا الحقل مطلوب"; prefer "<noun> مطلوب", see GLOSSARY), `multiline`, `inputMode`, `dir` (`"ltr"` for URLs, codes, emails), `validate(value) => string | null`. Safe inside a page `<form>`: the dialog stops its submit from bubbling to it.

Other kit pieces in `components/ui`: `Button` (variants `default | electric | secondary | outline | ghost | link | destructive | success`; sizes `sm | default | lg | xl | icon | icon-sm | icon-lg`), `Badge`, `Select`, `Input`, `Textarea`, `Dialog`, `AlertDialog`, `Tabs` (switching whole panels), `Tooltip`, `Skeleton`.

Directional icons (RTL): lucide icons are drawn for LTR. An icon drawn pointing right as "forward" (`ArrowRight`, `ChevronRight`) gets `rtl:rotate-180`; an icon chosen because it already points the RTL "forward" way (`ChevronLeft` as next / breadcrumb separator) gets `ltr:rotate-180`. Pick one per icon, never both.

Toasts use `react-hot-toast` (`toast.success("تم حفظ التغييرات")`, `toast.error(...)`).

## 6. Banned patterns

| Banned | Use instead |
|---|---|
| Raw palette classes (`slate-* gray-* blue-* green-* red-* orange-* purple-*`) and hex/`rgb()` | Tokens (`bg-card`, `text-success`, `border-border`) |
| `window.confirm()` | `useConfirm()` |
| `window.prompt()` | `usePrompt()` |
| `alert()` | `toast` (`react-hot-toast`) |
| `ml-* mr-* pl-* pr-* left-* right-* text-left text-right border-l/r` | `ms-* me-* ps-* pe-* start-* end-* text-start text-end border-s/e` |
| Raw `<select>` | `Select` from `components/ui/select` |
| Raw `<table>` | `ResponsiveTable` |
| Raw `<button>` | `Button` (`FilterTabs` for tab rows). Exception: custom-styled interactive surfaces inside the shell (`components/shell`, e.g. the topbar search trigger and sidebar group headers) may use `<button type="button">` with token classes and a visible focus ring |
| Per-page status colour/label maps | `<StatusBadge status=… />` (add the status to `STATUS_TONES`) |
| Gradient-clip headings (`bg-clip-text text-transparent`) | `PageHeader` |
| Full-page spinners | `LoadingState` |
| Toast-only load failures | `ErrorState` with `onRetry` |
| Hand-written `Intl`/`toLocaleString` for money or dates | `formatMoney`, `formatNumber`, `formatDateText`, `<Money>`, `<DateText>` |
| English UI copy, "المنتجات" | Arabic only; "الأصناف" (see `GLOSSARY.md`) |
| Unguarded `localStorage` | Wrap every access in try/catch (keys: `montra-admin-theme`, `montra-admin-nav`, `montra-admin-recent`) |

## 7. Navigation

Add **one entry** to `NAV_ITEMS` in `lib/nav/nav-config.ts`. Illustrative example (there is no `stock-moves` page; use your own key, label and path):

```ts
page("stock-moves", "حركة المخزون", "/stock/moves", ArrowLeftRight, "catalog", { keywords: ["جرد"] }),
```

- `page(key, label, path, icon, group, extra?)`: shows in the **sidebar**. `path` is relative to `/dashboard`. `group` is one of `home | operations | cabins | projects | catalog | finance | accounts | content | system`.
- `hidden(...)`: same arguments, but `placement: "palette"`, reachable only by Cmd+K and breadcrumbs. Use for settings tabs (`/settings?tab=…`), sub-reports and detail-less sub-pages.
- `action(key, label, path, group, keywords?)`: a quick action ("صنف جديد", `/…/new`) in the palette. The breadcrumb for `/<page>/new` takes its label from it.
- Extra fields: `keywords` (Arabic search aliases), `superAdminOnly`, `badge: "serviceActions"`.
- Dynamic routes (`[id]`, `/edit`) need no entry; breadcrumbs derive "تفاصيل" / "تعديل" from the parent.
- A redirect-only page goes in `REDIRECT_STUBS` instead.
- `npm test` fails (`lib/nav/__tests__/nav-config.test.ts`) if any static `app/dashboard/**/page.tsx` is missing from `nav-config`, or if keys/hrefs repeat.

## 8. Dark mode

- Tokens only; they flip automatically under `html.dark`. No `dark:` colour overrides, no hex.
- Theme: `useTheme()` from `@/lib/theme/theme` returns `{ theme, setTheme, toggleTheme }`; stored under `montra-admin-theme`; a no-flash script in `app/layout.tsx` applies it before paint.
- Check every new page in both themes.

## 9. Verification checklist (per page)

- [ ] `npx eslint <files you touched>` is clean. The gate is per file; the repo has pre-existing errors elsewhere, so whole-repo `npm run lint` is not expected to pass.
- [ ] `npx tsc --noEmit` shows no new errors; `npm test` passes.
- [ ] Viewed at **375px** (no horizontal page scroll, cards instead of table) and **1440px**.
- [ ] Viewed in **light and dark**.
- [ ] Keyboard path: Tab reaches every control with a visible focus ring; dialogs close on Escape; rows with `rowHref` are reachable.
- [ ] **Loading**, **error** (force a failed request, retry works) and **empty** states all render.
- [ ] No banned pattern from section 6 (grep for `confirm(`, `alert(`, ` ml-`, `text-left`, hex colours).
- [ ] All copy is Arabic and follows `GLOSSARY.md`; money, dates and statuses use the kit components.
- [ ] One electric CTA at most; destructive actions go through `useConfirm`.
- [ ] `npm test` runs the page hygiene test (`lib/design/__tests__/page-hygiene.test.ts`); when you migrate a page, delete it from `lib/design/legacy-pages.ts` in the same commit.
