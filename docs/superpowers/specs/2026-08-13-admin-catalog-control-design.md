# Admin Catalog Control — Design

**Date:** 2026-08-13
**Status:** Approved
**Goal:** Give the admin real control over products, product requests, and categories.

## Problem

The admin dashboard cannot manage a 1,291-product catalog:

- `GET /items` returns every item unsorted; [frontend-admin items page](../../../frontend-admin/app/dashboard/items/page.tsx) loads all of them and filters in memory. No pagination, no server-side sorting.
- The list is a card grid with no multi-select and no bulk actions.
- `Item` has no enable/disable field — a product can only be deleted, and deletion is blocked once the product is referenced by an order.
- The category picker on the item form is one flat list mixing main and sub categories; some scraped products are attached directly to a main category.
- The categories page is a flat list with no tree.
- There is no item import or export. `ExcelService` exists but only handles supplier listings.
- The trader item-request form does not upload images, and the admin review page does not display the images a request carries.

## Non-goals

- No change to the order, pricing, or supplier-assignment paths beyond adding an `isActive` read filter to customer-facing queries.
- No generic reusable bulk-operations framework — products only.
- No change to product slugs outside the single-item edit form.

## Existing code this builds on

| Concern | Location | State |
|---|---|---|
| Item CRUD, slug generation, activity logging | `backend/src/items/items.service.ts` | Works; reused, not replaced |
| Item request approve / merge / reject + notifications | `backend/src/item-requests/item-requests.service.ts` | Complete and tested |
| Admin request review UI | `frontend-admin/app/dashboard/item-requests/page.tsx` | Works; missing image display only |
| Trader request submit UI | `frontend-trader/app/dashboard/item-requests/page.tsx` | Works; missing image upload only |
| Image upload | `POST /upload/image` (`backend/src/upload/upload.controller.ts`) | JWT-only, no role restriction — traders can already call it |
| Category hierarchy | `Category.parentId`, `isActive`, `order` | Already in schema |
| Excel dependency | `xlsx` in backend | Already installed |

## Architecture

Two new backend services beside the existing `ItemsService`, which is consumed by the order path and must stay small:

- **`ItemsAdminService`** — paginated/sorted/filtered query and bulk operations.
- **`CatalogIoService`** — Excel export and import.

Both delegate writes through `ItemsService` where an existing code path applies, so imported and bulk-created products get the same Arabic slug generation and activity-log entries as hand-created ones.

### Routes

| Route | Role | Purpose |
|---|---|---|
| `GET /items/search` | ADMIN | Paged, sorted, filtered list → `{ data, total, page, limit }` |
| `POST /items/bulk` | ADMIN | `enable` \| `disable` \| `delete` \| `recategorize` |
| `GET /items/export` | ADMIN | `.xlsx` of the current filter, or of explicit ids |
| `POST /items/import` | ADMIN | Multipart + `dryRun` flag |
| `GET /categories/tree` | ADMIN | Two-level tree including inactive, with direct item counts |

**`GET /items/search` is a new route rather than a change to `GET /items`.** `apiClient.getItems()` has five consumers (three BOM-pattern pages, the item-requests merge picker, the items page); making the existing route paginated would silently truncate those pickers to one page. The static route must be declared **above** `@Get(':id')` in the controller or Nest routes `search` into the id handler.

## Section 1 — Data model

```prisma
model Item {
  // ...
  isActive Boolean @default(true)

  @@index([categoryId, isActive])
}
```

One migration, one column. All 1,291 existing rows backfill to `true`, so deploying the migration changes nothing visible until a product is toggled. No other schema change.

### Where `isActive` must filter

Customer-facing reads — filter:

- `backend/src/client-items/client-items.service.ts` — catalog list, detail, slug lookup
- `backend/src/chat/tools/chat-tools.service.ts` — chatbot product search
- `backend/src/categories/categories.service.ts` — item counts
- `frontend-client/app/sitemap.ts` via `fetchAllItemsForSitemap`

Internal reads — must **not** filter, or disabling a product breaks in-flight orders and suppliers' existing listings:

- `supplier-listings`, `projects/matching`, `shipping/shipping-cost`, `stock`, `admin` stats, `sub-orders`

**"Disabled" means hidden from the storefront only.** Existing orders, invoices, and supplier listings are unaffected and the toggle is reversible.

## Section 2 — Category taxonomy

The taxonomy is already exactly two levels deep (documented in `categories.service.ts`). This makes it a rule.

- **Rule:** an item's `categoryId` must reference a category with `parentId != null`. Enforced in `ItemsService` on create and on any update that sets `categoryId` → `400 Items must be assigned to a sub-category`.
- **Existing bad data:** enforcement would otherwise trap products already sitting on a main category — saving any edit to them would fail. Paired mitigation: a **"⚠ On a main category (N)"** filter chip on the products table that selects exactly those products for bulk re-categorization.
- Products are **not** auto-swept into a generated "أخرى / Other" sub-category. That would hide the problem and pollute the storefront taxonomy. The admin fixes them explicitly.
- `GET /categories/tree` returns **direct** item counts per node, not the rolled-up counts the storefront uses — the admin needs to see which node actually holds the products.
- Item form: flat dropdown → cascading Main → Sub selects, Arabic names shown.
- Categories page: flat list → nested tree with expand/collapse, direct item counts, active badge, inline add-sub.

## Section 3 — Query and bulk API

### `GET /items/search`

Params: `page`, `limit`, `search`, `categoryId` (matches the category **and its descendants**), `isActive`, `orphanCategory` (the ⚠ filter), `sortBy` ∈ `name | nameAr | createdAt | updatedAt | category`, `sortDir` ∈ `asc | desc`.

Returns `{ data, total, page, limit }`.

### `POST /items/bulk`

Body accepts **either** `{ ids: string[] }` **or** `{ filter: {...} }` using the same shape as the search params, so "select all 1,291 matching" is one small request rather than 1,291 ids.

```ts
{ action: 'enable' | 'disable' | 'delete' | 'recategorize',
  ids?: string[], filter?: ItemSearchFilter,
  categoryId?: string }   // required for recategorize; must be a sub-category
→ { affected: number, skipped: Array<{ id: string, name: string, reason: string }> }
```

- **Never all-or-nothing.** `delete` skips any product referenced by an order item, BOM item, supplier listing, or item request, and reports which and why. A product that has ever been sold is not deletable; failing the whole batch or orphaning an order are both wrong.
- Every bulk operation writes activity-log entries through the existing `ActivityLogsService`, matching single-item edits.

## Section 4 — Import / export

**One endpoint with a `dryRun` flag**, not separate preview and commit endpoints — the same code path serves both, so the preview cannot disagree with what the commit does.

### Columns

`id · name · nameAr · description · descriptionAr · categorySlug · brand · isActive · minStock · length · width · height · weight · images · specifications`

- `id` present → update that item. `id` blank → create.
- `categorySlug` must resolve to a sub-category.
- `images` = comma-separated URLs. `specifications` = a JSON string. `isActive` accepts `TRUE/FALSE/1/0/نعم/لا`.
- **`slug` is exported for reference and ignored on import.** Product slugs are live Arabic SEO URLs already in the sitemap; a stray paste must not silently break them. Slug edits stay in the single-item edit form.
- Created rows go through `ItemsService.create` → Arabic slug generated, activity logged.

### Behaviour

`dryRun: true` returns a per-row report (`create | update | error`, with row number and reason) and writes nothing. The real run applies every valid row, skips invalid ones, and returns the same report shape. Caps: 2,000 rows, 5 MB.

## Section 5 — Admin UI

**Products page** — data table replacing the card grid:

- Columns: checkbox, thumbnail, name (EN + AR), category path, brand, inline status `Switch`, row menu.
- Filter bar: search, Main-category select → Sub-category select, status filter, ⚠ orphan chip.
- Sortable headers; pagination footer with page-size selector (default 50).
- Header actions: Import, Export.
- Selection reveals a sticky toolbar: Enable · Disable · Change category · Export selected · Delete, plus a banner *"50 on this page selected — select all N matching this filter"* that switches the bulk request from ids to filter.
- Destructive actions confirm, then report skips (`"12 disabled, 3 skipped: used in orders"`).

**Import dialog** — drop file → `dryRun` preview table with create/update/error counts and per-row errors → Confirm.

**Categories page** — nested tree.

**Item form** — cascading Main → Sub, plus an Active switch.

## Section 6 — Product requests

Backend is complete; this is UI only.

- **Trader form:** multi-image upload (max 5, drag-drop, thumbnails, remove) posting to `POST /upload/image`, sending `images: string[]` — `CreateItemRequestDto` already accepts it. New strings go in the trader app's `lib/i18n/translations.ts` (AR/EN).
- **Trader list:** display uploaded images; surface `rejectionReason` prominently on rejected rows.
- **Admin review:** render submitted images as a gallery in the request card and in the approve dialog. `approve` already falls through to `request.images`, so approved products keep their photos — they are only invisible today.

## Testing

TDD, against the project's real-MySQL e2e setup.

- Role guards on every new route: non-admin → 403.
- Search: pagination totals, each `sortBy`, descendant-category matching, `orphanCategory` filter.
- Bulk: filter-target equivalence with ids-target; `delete` skips referenced items with reasons; activity logs written.
- Import: **round-trip idempotency** — export → re-import unchanged → zero modifications; `dryRun` writes nothing; invalid rows reported and skipped without blocking valid ones; sub-category rule enforced.
- Storefront: a disabled product is absent from the client catalog, search, slug lookup, and sitemap, but still resolves inside an existing order.

## Rollout

Six independently deployable phases:

1. `isActive` migration + storefront filters + single-item toggle
2. `GET /items/search` + admin data table + sorting/filters
3. Multi-select + `POST /items/bulk` + bulk toolbar
4. `GET /categories/tree` + tree page + cascading picker + sub-only rule + ⚠ orphan filter
5. Export + import
6. Trader request images + admin gallery

## Risks

- **Prod vs local data.** The local dev DB holds 43 items; prod holds 1,291. The "on a main category" count and any category cleanup must be verified against prod, not localhost.
- **Migration on prod.** `isActive` defaults to `true`, so the migration is additive and safe, but it must run through the existing migration pipeline before the storefront filter code deploys — otherwise the filter references a missing column.
- **Route ordering.** `GET /items/search` must precede `GET /items/:id` in the controller.
