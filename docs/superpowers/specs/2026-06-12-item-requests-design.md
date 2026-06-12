# Item Requests — Design Spec

**Date:** 2026-06-12
**Status:** Approved by user (scope: core flow + duplicate detection; Excel integration deferred)

## Problem

The catalog is admin-only: `Item` creation requires `ADMIN` role, and suppliers can only
attach a `SupplierListing` to an existing `itemId` (Excel import rejects unknown items with
`Item not found`). A supplier holding stock of a product not in the catalog has no path in
the system — leading to lost GMV, off-platform sales, or the dangerous workaround of listing
under a "closest match" item (wrong deliveries → returns charged to the 14-day Montra
guarantee, unfair `reliabilityScore` penalties, disputes).

## Decisions (locked with user)

1. **Scope (MVP):** request submission + admin review (approve/merge/reject) + notifications
   + duplicate-detection suggestions while typing. Excel `Item not found` → draft requests is
   **deferred** to a later phase.
2. **Categories:** supplier must pick an existing category; a free-text `categoryNote` lets
   them flag "needs a new category". Admin can create the category in the existing categories
   screen and edit the request's category before approving.
3. **Listing creation:** **manual** — approval creates only the `Item`. The supplier gets a
   notification with a direct link to create their listing on the new item. No listing data
   (price/stock/leadTime) is collected on the request.
4. **Architecture:** separate `ItemRequest` table (not a `DRAFT` status on `Item`) so no
   catalog/search/BOM query can ever leak unapproved items.

## Data Model (Prisma)

```prisma
enum ItemRequestStatus {
  PENDING
  APPROVED
  MERGED
  REJECTED
  CANCELLED
}

model ItemRequest {
  id              String            @id @default(uuid())
  supplierId      String            // TraderProfile.id
  name            String
  nameAr          String?
  description     String?           @db.Text
  descriptionAr   String?           @db.Text
  categoryId      String
  categoryNote    String?           // "needs new category called X"
  brand           String?
  specifications  Json?
  images          Json?             // URLs from existing upload module
  status          ItemRequestStatus @default(PENDING)
  reviewedById    String?           // admin User.id
  reviewedAt      DateTime?
  rejectionReason String?           @db.Text
  resultingItemId String?           // created (APPROVED) or linked (MERGED) item
  createdAt       DateTime          @default(now())
  updatedAt       DateTime          @updatedAt

  supplier      TraderProfile @relation(fields: [supplierId], references: [id], onDelete: Cascade)
  category      Category      @relation(fields: [categoryId], references: [id])
  resultingItem Item?         @relation(fields: [resultingItemId], references: [id])

  @@index([supplierId])
  @@index([status])
  @@map("item_requests")
}
```

`NotificationType` gains: `ITEM_REQUEST_SUBMITTED` (to admins), `ITEM_REQUEST_REVIEWED`
(to the supplier).

## Backend — new module `src/item-requests/`

| Endpoint | Role | Behavior |
|---|---|---|
| `POST /item-requests` | TRADER | Create request (validates category exists) |
| `GET /item-requests/mine` | TRADER | Own requests, newest first |
| `PATCH /item-requests/:id/cancel` | TRADER | Owner + `PENDING` only → `CANCELLED` |
| `GET /item-requests/similar?q=` | TRADER | Duplicate detection: search `Item` by `name`/`nameAr`/`brand` contains, limit ~8 |
| `GET /item-requests` | ADMIN | List, filterable by `status`, includes supplier + category |
| `PATCH /item-requests/:id/approve` | ADMIN | Body = optional field overrides; transaction: create `Item` → mark request `APPROVED` + `resultingItemId` → notify supplier |
| `PATCH /item-requests/:id/merge` | ADMIN | Body = `{ itemId }` (must exist); mark `MERGED` + `resultingItemId`; notify supplier |
| `PATCH /item-requests/:id/reject` | ADMIN | Body = `{ reason }` (required); mark `REJECTED`; notify supplier |

**State rules:** every admin decision and supplier cancel require current status `PENDING`,
otherwise `409 Conflict` — resolves the "supplier cancels while admin approves" race.
Ownership checks on all trader endpoints (no IDOR). Follow existing module conventions
(controller + service + DTOs with class-validator, `JwtAuthGuard` + `RolesGuard`).

**Approval notification link:** points the supplier at listing creation for the new item.

## Trader frontend (`frontend-trader`)

- New page `app/dashboard/item-requests/`: table of own requests (status chip, rejection
  reason, link to resulting item when approved/merged) + "Request new item" form.
- Duplicate detection: while typing the name (debounced), call `/item-requests/similar` and
  render matching existing items with an "Add your listing to this item instead" shortcut to
  the existing listing-creation flow.
- Entry point button on the existing `dashboard/listings` page.
- Bilingual (AR/EN) per the app's i18n conventions.

## Admin frontend (`frontend-admin`)

- New page `app/dashboard/item-requests/`: pending queue (filter by status), request detail
  with three actions:
  - **Approve:** pre-filled, editable item form (admin can fix names/category/specs first).
  - **Merge:** item search picker.
  - **Reject:** required reason textarea.
- Pending-count badge in the sidebar navigation.

## Testing

- Unit tests for the service: status transitions (including 409s), ownership checks,
  approve transaction (Item created + request updated atomically), similar-search behavior.
- E2E tests following the existing `backend/test/e2e` patterns (real MySQL test DB): full
  lifecycle per decision path, role enforcement, IDOR attempts (trader A cannot read/cancel
  trader B's request).
- Frontends: `tsc --noEmit` clean.

## Out of scope (deferred)

- Excel import integration (failed `Item not found` rows → draft requests).
- Proposing new categories as structured data (covered by `categoryNote` free text).
- Auto-creation of the supplier listing on approval.
