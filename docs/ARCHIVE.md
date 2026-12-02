# Archived data (`archive_*` tables)

Reorg phase 1 removed the code of systems Montra no longer runs. Their data was
**kept**, not dropped: migration
`backend/prisma/migrations/20261203400000_archive_legacy_systems` renamed each
table to `archive_<name>`. Nothing in the application reads or writes these
tables any more.

## What the migration did

1. Dropped the foreign keys **into** the archived tables from live tables
   (`delivery_notes.projectOrderId`, `commission_records.projectOrderId`). The
   columns, their unique keys and indexes stay: they still hold the id of the
   archived project order.
2. Dropped every foreign key **of** the archived tables, so an archived row never
   blocks deleting a live user, trader, item, order or project. (The implicit
   `order_assignments_itemId_fkey` index went with its FK.)
3. Reset projects stuck in the retired quoting flow: `PENDING_QUOTES` / `QUOTED`
   → `DRAFT`. A project's old quotation is in `archive_project_quotes`
   (`projectId`). `ORDERED` projects keep their status; their BOM stays
   read-only as the basis of the archived orders.
4. `RENAME TABLE` for the ten tables below (rows, columns, primary keys and
   index names unchanged).

`schema.prisma` declares each table as an `Archive*` model with `@@ignore`: it
keeps `prisma migrate diff` in sync, but generates **no Prisma Client API**.
Read them with SQL only, and never add relations to them.

## The tables

| Archived table | System | Why removed | Notes |
|---|---|---|---|
| `archive_supplier_offers` | Montra-managed project awarding | Projects are a free BOM tool (docs/BOM_TOOL.md); Montra no longer collects offers or awards | One offer per supplier (`SINGLE`) or split (`COMPOSITE`, `supplierId` null). `totalPrice` = marked-up, `supplierTotalPrice` = cost. `isCurrent=false` = superseded by a regeneration |
| `archive_supplier_offer_items` | 〃 | 〃 | Lines; `bomItemId` → `bom_items` (may no longer exist), `itemId` → `items` |
| `archive_project_quotes` | 〃 | 〃 | The Montra quotation shown to the customer: `customerPrice`, `supplierCost`, `status` (`PUBLISHED`/`ACCEPTED`/`REJECTED`/`SUPERSEDED`), `rejectionReason`, `publishedById` → `users` |
| `archive_project_orders` | 〃 | 〃 | One per awarded supplier. `total` = what the customer paid; commission fields as accrued. `commission_records.projectOrderId` and `delivery_notes.projectOrderId` point here |
| `archive_project_order_items` | 〃 | 〃 | Lines at **supplier** unit prices (the customer never saw them) |
| `archive_quote_requests` | Manual quote requests | A cart with unpriced items now goes to the open market (`POST /quote-requests/to-market`) | **Contains PII** (name, phone, e-mail, address, map link). `accessTokenHash` is the hash of the customer's private link |
| `archive_quote_request_items` | 〃 | 〃 | `unitCost` = internal cost, `unitPrice` = customer price, `sourceNote` = where the team sourced it |
| `archive_order_assignments` | Old per-item supplier assignment | Replaced by sub-orders (`sub_orders`, `sub_order_assignments`) | Per order line: supplier, attempt, `PENDING/ACCEPTED/REJECTED/TIMEOUT`, timeout |
| `archive_pricing_rules` | Pricing rules | Never read by the pricing engine | Configuration JSON only |
| `archive_payment_transactions` | Paymob card gateway | Gateway retired; checkout is bank transfer (+ wallet) | Raw gateway callbacks in `payload`; amounts in piastres (`amountCents`) |

Other leftovers that still point at archived rows (no foreign key):

- `projects.assignedTraderId` — the single supplier of an archived award
  (still a live FK to `trader_profiles`; never shown to the customer).
- `commission_records.projectOrderId`, `delivery_notes.projectOrderId`.
  Commissions of archived project orders still count in a trader's balance and
  invoices; their delivery notes are read-only (confirming one answers 400 and
  the auto-confirm job skips them).
- `notifications.metadata` may hold `projectOrderId`, `quoteId`,
  `quoteRequestId`; push routing now opens the project or nothing.
- Settings keys `project_commission_rate`, `project_quote_min_margin_percent`
  were removed from the settings registry; old `system_settings` rows are
  harmless and can be deleted.

## How to read them

```sql
-- A customer's archived project orders with their lines
SELECT o.orderNumber, o.status, o.total, o.createdAt,
       i.itemId, i.quantity, i.unitPrice AS supplierUnitPrice
FROM archive_project_orders o
JOIN archive_project_order_items i ON i.projectOrderId = o.id
WHERE o.userId = :userId
ORDER BY o.createdAt;

-- The quotation history of a project
SELECT q.status, q.customerPrice, q.supplierCost, q.deliveryDays, q.publishedAt, q.rejectionReason,
       s.supplierId, s.type
FROM archive_project_quotes q
JOIN archive_supplier_offers s ON s.id = q.offerId
WHERE q.projectId = :projectId
ORDER BY q.publishedAt DESC;

-- Commission booked on archived project orders
SELECT c.id, c.traderId, c.margin, c.status, o.orderNumber
FROM commission_records c
JOIN archive_project_orders o ON o.id = c.projectOrderId;

-- A quote request by its reference
SELECT r.*, i.itemName, i.quantity, i.unitPrice
FROM archive_quote_requests r
LEFT JOIN archive_quote_request_items i ON i.quoteRequestId = r.id
WHERE r.reference = 'QR-XXXXXX';
```

Run them with a read-only database user. Do not write to archive tables.

## Retired API routes (410 for one release)

Old app builds may still call these; they answer `410 Gone` with a stable code
and are to be deleted in the release after next:

| Code | Routes |
|---|---|
| `PROJECT_AWARDING_RETIRED` | `GET /projects/:id/orders`, `GET /projects/:id/quote`, `GET /projects/:id/offers`, `POST /projects/:id/quote/accept`, `POST /projects/:id/quote/reject`, `POST /projects/:id/accept-offer`, `POST /projects/:id/generate-offers`, `/traders/projects/my-projects[/:id]`, `/trader/project-orders/:id[/:action]` |
| `QUOTE_REQUESTS_RETIRED` | `/quote-requests` (create), `/quote-requests/mine`, `/quote-requests/access[/accept\|/decline]` |

Removed without a stub (only web admin / internal callers): `/admin/projects/:id/offers`,
`/admin/projects/:id/quote`, `/admin/projects/disintermediation-signals`,
`/admin/quote-requests/*`, `/supplier/orders/*`, `/orders/:id/assignments[/manual]`,
`/projects/:id/matching-items`.

## Privacy and deletion

- The superadmin purge targets do **not** touch archive tables: purging a user
  or trader leaves their archived rows (orphaned ids). `archive_quote_requests`
  holds personal data of guests and customers; answer a deletion request with
  a manual `DELETE ... WHERE phone = ? OR userId = ?` (and its items).
- To drop an archive for good: export it, then a migration with
  `DROP TABLE archive_<name>;` plus removing its `Archive*` model from
  `schema.prisma` in the same change.
