# Admin Dashboard Redesign — Sub-project 2: Page Migration

**Date:** 2026-10-05
**Builds on:** `2026-10-05-admin-dashboard-foundation-design.md` (sub-project 1, branch `feature/admin-foundation`)
**Status:** Scope approved in the programme breakdown ("Simple pages — move ~50 list/form pages onto the foundation").
The owner told the controller to continue with the recommended path.

## Goal

Every admin page outside the heavy workflows follows `frontend-admin/ADMIN_DESIGN_SYSTEM.md`. That means:
- one header (`PageHeader`);
- tokens only, so pages are readable in light and dark;
- statuses through `StatusBadge`;
- lists through `ResponsiveTable`, which shows cards on mobile;
- loading, error and empty states through the kit;
- `useConfirm`/`usePrompt` instead of browser dialogs;
- kit controls instead of raw `<select>`/`<table>`;
- logical direction classes;
- Arabic copy per `GLOSSARY.md`.

The system enforces the rules itself: a hygiene test fails when a migrated page regresses.

## Scope

61 pages, migrated in 8 area batches:

| Batch | Pages (under `app/dashboard/`) |
|---|---|
| Operations | order-deposits, returns, returns/[id], returns/analytics, service-requests, service-requests/[id], maintenance, maintenance/[id], support, support/[id] |
| Cabins | cabin-orders, cabin-orders/deposits, cabin-manufacturers, cabin-manufacturers/new, cabin-manufacturers/[id] |
| Projects & BOM lists | projects, projects/signals, bom-patterns, bom-patterns/coverage |
| Catalog | item-requests, listings/pending-review, stock, categories, categories/new, categories/[id]/edit, brands, brands/new, brands/[id]/edit, items/new, items/[id]/edit |
| Finance | commissions, commissions/ledger, commissions/supplier-payouts, invoices, financial/traders, financial/traders/[id], wallet, wallet/[userId] |
| Accounts | traders, traders/new, users, users/[id], admins |
| Content | banners, banners/new, banners/[id]/edit, blogs, blogs/new, blogs/[id]/edit, blog-categories, reviews, completed-projects, sections, sections/new, sections/[id]/edit |
| System | whatsapp, notifications, service-coverage, settings, danger-zone, activity |

**Out of scope:**
- The heavy workflows, which belong to sub-project 3: orders/[id], cabin-orders/[id], cabin-catalog, bom-patterns/new, bom-patterns/[id], bom-patterns/[id]/edit, projects/[id], projects/[id]/offers, traders/[id] and analytics. They stay on the legacy allowlist.
- The three redirect stubs.
- Pilots already done.
- Any API or backend change, and any behaviour removal.

## Migration contract (per page)

1. **Header.** Use `PageHeader` (title, description, actions, `backHref` on detail/form pages). Remove the gradient-clip and hand-rolled h1s. The title wording matches the nav label in `lib/nav/nav-config.ts`.
2. **Colours.** Replace every raw palette class, `bg-white`/`text-black` and hex value with tokens. Private status-colour maps are deleted in favour of `StatusBadge`. Domain-specific tone overrides use the local-override pattern documented in ADMIN_DESIGN_SYSTEM.md. Charts use `CHART_COLORS`.
3. **Lists.** Use `ResponsiveTable` with a mobile `title`/`subtitle`/`meta` mapping. Keep server pagination where it exists, using `Pagination`. Client lists that already paginate use `Pagination` client-side. Filters use `FilterTabs`/`SearchInput`/kit `Select`.
4. **States.** The primary fetch shows `LoadingState` while loading, `ErrorState onRetry` on failure (an existing toast may stay), and `EmptyState` with a useful action when empty. Use `useAsync` where the page has one primary fetch; otherwise keep the existing loader and add the states.
5. **Dialogs.**
   - `confirm()` becomes `useConfirm`, with tone `destructive` for deletes.
   - `prompt()` becomes `usePrompt`, or `useConfirm` with `withReason` when a reason is needed.
   - Ad-hoc modals stay as they are unless they are raw HTML.
6. **Controls.** Raw `<select>`/`<table>`/`<button>` become kit components.
7. **Direction and formatting.** Use logical classes only. Money goes through `Money`, dates through `DateText`, and IDs and emails sit in `<bdi dir="ltr">`.
8. **Behaviour preserved.** Every column, field, filter, action, API call and toast message stays (copy may be normalised to the glossary). Validation rules stay unchanged.
9. **Feature components** in `components/<area>/` that a migrated page renders get the same colour and direction fixes. Their APIs don't change.

## Enforcement — page hygiene test

`lib/design/__tests__/page-hygiene.test.ts` scans every `app/dashboard/**/page.tsx`. Every page **not** listed in `lib/design/legacy-pages.ts` must have zero hits for:
- `confirm(`/`prompt(`/`alert(` with a literal;
- raw palette colour classes;
- `bg/text/border-white|black`;
- hex colours;
- `bg-clip-text`;
- physical direction classes;
- raw `<select>`/`<table>`.

The allowlist is a ratchet:
- every entry must exist;
- every entry must still violate at least one rule, so a page that has become clean must be removed from the list.

The allowlist starts with every un-migrated page. Each batch removes its pages. After sub-project 2, only the 10 heavy pages remain.

## Verification (per batch)

- `npm test` (hygiene + unit), `npx tsc --noEmit`, `npx eslint <touched files>`, `npm run build` at the end.
- Playwright against the running dev stack:
  - every page in the batch loads with no console errors and no page-level horizontal scroll at 375;
  - one representative page per batch is captured at 1440 light, 1440 dark and 375 dark (small JPEGs, deleted after inspection — disk is tight).
- No mutation of real data. Destructive confirms are opened and cancelled only.
