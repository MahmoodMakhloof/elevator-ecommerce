# Composite Offers — Multi-Supplier Fulfillment for Project Orders

**Date:** 2026-06-13
**Problem:** (docs/BREAK-THE-SYSTEM-CASES.md, case 1) Offer generation requires a single
supplier to stock *every* BOM item (`offers.service.ts:169-215`). When no single supplier
qualifies — even though the union of suppliers covers the whole BOM — the client sees
"no offers" and the sale is lost. The bigger the project, the likelier the failure.

## Decision summary

When no single supplier covers the full BOM, generate one **composite offer** that splits
the BOM across the fewest/cheapest set of suppliers. Accepting a composite offer creates
**one ProjectOrder per supplier** (the project-side equivalent of marketplace SubOrders),
so all existing per-trader machinery — status state machine, trader authorization,
delivery notes, invoices, commission accrual — is reused unchanged.

### Why per-supplier ProjectOrders instead of routing through marketplace Order/SubOrder

The user's framing was "reuse SubOrders logic like the regular cart". Literally routing
project acceptance through `Order`+`SubOrder` was considered and rejected: project
fulfillment already has its own complete per-trader machinery keyed on `ProjectOrder.id`
(delivery-notes.service, commission.service `accrueProjectOrderCommission`, invoice HTML,
trader project-order pages, PRJ- numbering). Marketplace SubOrders carry checkout-only
concerns (loyalty discounts, shipping sections, return windows, forced-assignment flow)
that don't apply to RFQ offers with pre-agreed prices. What we actually reuse:

1. **The splitting algorithm pattern** from `orders.service.ts:320` (`planSuppliersForOrder`):
   prefer single supplier; else greedy min-cost set cover.
2. **The per-supplier-record pattern** of SubOrders, applied to ProjectOrder (1 project → N
   ProjectOrders, each single-trader).

## Data model changes (prisma/schema.prisma)

1. `SupplierOffer`
   - `supplierId String?` (nullable; null for composite offers), relation optional.
   - `type OfferType @default(SINGLE)` — new enum `OfferType { SINGLE COMPOSITE }`.
   - `supplierCount Int @default(1)` — for display.
2. `SupplierOfferItem`
   - `supplierId String?` + optional relation to `TraderProfile` — which supplier fulfils
     this line. Set for ALL offer items (single and composite) going forward; null on
     legacy rows means "use offer.supplierId".
   - `leadTimeDays Int?` — per-line lead time (composite delivery estimate = max).
3. `Project` ↔ `ProjectOrder`: 1:1 → 1:N
   - Drop `@unique` from `ProjectOrder.projectId`; `Project.projectOrder ProjectOrder?`
     becomes `projectOrders ProjectOrder[]`.
   - Drop `Project.projectOrderId` column. Guards that read it switch to
     `status === ORDERED` / `projectOrders.length > 0`.
   - Keep `Project.assignedTraderId` as display-only: set when the accepted offer has
     exactly one supplier, null for composite. All *logic* (trader project listing,
     admin filter) switches to relation queries: `projectOrders: { some: { traderId } }`.

Migration is additive/relaxing; existing rows need no backfill (`type` defaults to
SINGLE; per-item supplierId stays null on legacy offers; dropping `projects.projectOrderId`
loses no information because `project_orders.projectId` holds the same link).

## Offer generation (offers.service.ts)

Phase 1 (unchanged): build `supplierMap` of per-supplier candidate lines; emit ranked
single-supplier offers for every supplier covering the whole BOM (now also stamping
per-item `supplierId` + `leadTimeDays`).

Phase 2 (new — only when **zero** single-supplier offers exist):
- For each BOM item, collect candidate (supplier, listing) pairs already gathered.
- If some BOM item has **no** candidate at all → still zero offers, but the generate
  endpoint now returns which items are unfulfillable (see API below).
- Else run greedy set cover (mirroring `planSuppliersForOrder`): repeatedly pick the
  supplier covering the most remaining BOM items, tie-break by lower supplier cost for
  those items; assign covered items to that supplier at its (cheapest) listing price.
- Build ONE composite offer: same commission markup per line as today,
  `totalPrice = Σ` marked-up lines, `deliveryEstimateDays = max(leadTimeDays)`,
  `coverageRatio = 1.0`, `rank = 1`, `type = COMPOSITE`, `supplierId = null`,
  `supplierCount = distinct suppliers`.

Composite offers are a fallback only — when at least one single-supplier offer exists,
behavior is unchanged (YAGNI; "composite as cheaper alternative" can come later).

### API shape
- `POST /projects/:id/generate-offers` now returns
  `{ offers: SupplierOffer[], unfulfillableItems: { bomItemId, itemName, quantity }[] }`
  (was a bare array). The two in-repo frontends are updated with it.
- `GET /projects/:id/offers` keeps returning the array (now possibly containing a
  composite offer with `items[].supplier` populated). The existing PII strip of
  `supplierUnitPrice/supplierTotalPrice` stays.

## Acceptance (projects.service.ts `acceptOffer`)

- Re-validate availability at acceptance time for every offer line (listing still ACTIVE,
  supplier active+verified, stock ≥ qty) — offers can be stale; composite makes this
  more likely. On failure → 400 with a "regenerate offers" message. (This also fixes the
  existing staleness gap for single offers.)
- Group offer items by `supplierId` (single offer → one group via `offer.supplierId`).
- In ONE transaction, for each group create a ProjectOrder exactly as today (own
  `PRJ-…` orderNumber with a per-group suffix when composite, own totals, own
  commissionRate/commissionAmount derived from that group's marked-up vs supplier sums),
  then update the project: `status = ORDERED`, `assignedTraderId` = the single supplier
  or null when composite.
- Notify each assigned trader (existing notifications service).
- Guard "already accepted" switches from `project.projectOrderId` to
  `projectOrders.length > 0` (same in `offers.service.ts:33` regeneration guard).

Everything downstream (status updates, delivery notes, invoice HTML, commission accrual,
COD payment flip) already operates per ProjectOrder per trader — no changes.

## Query/read-path changes

- `projects.service.getProjectOrder` → `getProjectOrders` (returns array; client page
  renders one card per order).
- `traders-projects.service` (`assignedTraderId: traderId` filters at :15 and :103) →
  `projectOrders: { some: { traderId } }`, and the mapped `order` for a project returns
  only THIS trader's order(s).
- `admin-projects.service:29` trader filter → same relation query; admin project detail
  includes all `projectOrders`.

## Frontend

- **frontend-client `OfferList.tsx`:** composite offer card — "عرض مركّب · N suppliers"
  badge instead of single supplier name; expanded breakdown groups lines by supplier
  (supplier names are already shown to clients on single offers, so no new disclosure);
  same accept button/endpoint. Empty state lists `unfulfillableItems` when present.
- **frontend-client project page + project-orders pages:** render a list of orders
  (status/total per order) instead of a single embedded order; "accepted supplier"
  section becomes "accepted suppliers" when composite.
- **frontend-trader:** unchanged UI; backend filter change makes composite projects
  appear, each trader sees only their own order for the project.
- **frontend-admin:** project detail shows all project orders.

## Testing

- Unit (offers.service): composite generated only when no single covers; greedy picks
  fewest suppliers / cheapest tie-break; per-item supplierId stamped; unfulfillable items
  reported; composite not generated when a single offer exists.
- Unit (projects.service.acceptOffer): composite → N ProjectOrders with correct splits,
  commission per order sums to offer margin; stale-stock acceptance rejected; project
  status/assignedTraderId semantics.
- Existing suites for traders-projects / admin filters updated to relation queries.
- e2e: full flow — project → BOM → generate (forced composite) → accept → per-trader
  status updates → both orders DELIVERED → two commission records.

## Out of scope (noted for later)

- Admin sourcing queue for BOM items no supplier carries (the interim solution in the
  case doc) — the generate response now surfaces `unfulfillableItems`, which is the
  hook for that future queue.
- Offering a composite even when single-supplier offers exist (price-optimization upsell).
- Stock reservation at offer time.
