# Module Audit Report: Stock, Inventory & Supplier Listings

## Executive Summary

The platform has a supplier-listing model and a `reservedStock` field, but the reservation lifecycle is not implemented. Stock is checked at checkout but not reserved, leading to systematic overselling. Manual admin assignments, supplier accept/reject, and timeout fallback all mutate stock non-atomically. Excel import allows negative stock and prices. Items can be deleted while referenced by historical orders due to cascade deletes. These issues make inventory unreliable at any meaningful scale.

## Architecture Review

- **Listings:** `SupplierListing` links `Item` + `TraderProfile` with `supplierPrice`, `stock`, `reservedStock`.
- **Price history:** `ListingPriceHistory` audits changes.
- **Stock service:** `StockService.getStockSummary` computes `availableStock = totalStock - totalReservedStock`.
- **Excel import:** Suppliers can bulk-update listings via spreadsheet.

## Business Logic Review

- `reservedStock` exists in schema but is not populated by the sub-order flow.
- Stock decrement happens on forced assignment in `assignSubOrderToTrader`.
- Returns restore stock to `returnRequest.traderId`, which may not be the supplier whose stock was originally decremented.

## Security Review

- `ItemsService.remove()` can cascade-delete order items if no listings exist.
- Excel import lacks validation, allowing negative stock/prices.
- Suppliers can delete listings with pending reservations (but reservations don't exist yet).

## Performance Review

- `getStockSummary` aggregates across all listings; unbounded.
- `findAvailable`/`findAll` listings queries include supplier relations.

## Database Review

- `SupplierListing.stock` and `reservedStock` are `Int` with no `CHECK` constraints.
- `SupplierListing.supplierPrice` is `Float`.
- `Item` cascade-deletes historical line items.

## API Review

- Supplier listing CRUD, Excel import/export, admin review.
- Route shadowing: `GET /supplier/listings/export/excel` is matched by `@Get(':id')`.

## Code Quality Review

- Heavy use of `any`.
- Route ordering bug prevents Excel export.
- No centralized stock-movement abstraction.

## Production Risks

1. Overselling due to no reservation.
2. Negative stock/prices via Excel import.
3. Inventory restored to wrong supplier.
4. Historical order corruption via item deletion.
5. Phantom stock from concurrent accept/reject/timeout.

## Discovered Bugs

### Bug 1: No Stock Reservation at Checkout
- **Severity:** Critical
- **Location:** `backend/src/orders/orders.service.ts:245-281`; `backend/src/sub-orders/sub-orders.service.ts:49-181`
- **Why:** Checkout only checks gross stock. `reservedStock` is never incremented.
- **Reproduce:** Two card orders for same last item; both succeed; one cannot be fulfilled.
- **Root cause:** Reservation lifecycle not implemented.
- **Best solution:** Reserve at order creation, decrement on assignment, release on cancellation/refund/timeout.

### Bug 2: Manual Admin Assignment Over-Reserves
- **Severity:** High
- **Location:** `backend/src/orders/orders.service.ts:1308-1355`
- **Why:** Checks `(listing.stock || 0) < quantity`, ignores `reservedStock`.
- **Reproduce:** Listing stock=5, reservedStock=5; assign qty=3 → reservedStock=8.
- **Best solution:** Use effective availability `stock - reservedStock`.

### Bug 3: Supplier Accept/Reject Non-Atomic
- **Severity:** High
- **Location:** `backend/src/supplier-orders/supplier-orders.service.ts:222-330,335-563`
- **Why:** Status updated first, then stock updated separately without transaction/guard.
- **Best solution:** Wrap status + stock in transaction with guarded `updateMany`.

### Bug 4: Timeout Fallback Cron Reserves Stock Non-Atomically
- **Severity:** High
- **Location:** `backend/src/services/score-recalc-cron.service.ts:46-149`
- **Why:** Decrements old reservedStock, creates new assignment, increments new reservedStock — none transactional.
- **Best solution:** Wrap in transaction with `FOR UPDATE`.

### Bug 5: Excel Import Allows Negative Stock and Price
- **Severity:** Critical
- **Location:** `backend/src/excel/excel.service.ts:61-75`; `backend/src/supplier-listings/supplier-listings.service.ts:461-538`
- **Why:** Parses values with `parseInt`/`parseFloat` and only filters `isNaN`. No DTO validation applied.
- **Reproduce:** Upload `.xlsx` with `stock=-1000`, `supplier_price=-1`.
- **Best solution:** Validate every parsed row before DB write; add DB `CHECK` constraints.

### Bug 6: Supplier Can Delete Listing with Reserved Stock
- **Severity:** High
- **Location:** `backend/src/supplier-listings/supplier-listings.service.ts:341-397`
- **Why:** Deletion blocked only by active suborders/assignments/project orders, not `reservedStock`.
- **Best solution:** Block deletion/deactivation when `reservedStock > 0`.

### Bug 7: Missing DB Constraints on Stock Fields
- **Severity:** High
- **Location:** `backend/prisma/schema.prisma:1001-1027`
- **Why:** No `CHECK` constraints for `stock >= 0`, `reservedStock >= 0`, `reservedStock <= stock`.
- **Best solution:** Add SQL `CHECK` constraints.

### Bug 8: Returns Restore Stock to Wrong Supplier
- **Severity:** Medium
- **Location:** `backend/src/returns/returns.service.ts:919-940`
- **Why:** Uses `returnRequest.traderId` instead of supplier recorded at stock decrement.
- **Best solution:** Persist original supplier on return and restore to that supplier.

### Bug 9: ItemsService.remove() Can Cascade-Delete Order Items
- **Severity:** High
- **Location:** `backend/src/items/items.service.ts:169-212`
- **Why:** Only checks supplier listings, not order/suborder/project/return/BOM references.
- **Best solution:** Block deletion if referenced by any operational/historical record.

### Bug 10: Route Shadowing Prevents Excel Export
- **Severity:** Medium
- **Location:** `backend/src/supplier-listings/supplier-listings.controller.ts:62,94`
- **Why:** `@Get(':id')` registered before `@Get('export/excel')`.
- **Best solution:** Move static routes before parameter routes.

### Bug 11: Stock Summary Cannot See In-Flight Commitments
- **Severity:** Medium
- **Location:** `backend/src/stock/stock.service.ts:62-124`
- **Why:** Sub-order flow never populates `reservedStock`.
- **Best solution:** Implement reservation lifecycle.

## Recommended Fixes

1. Implement stock reservation lifecycle.
2. Add DB `CHECK` constraints.
3. Validate Excel rows before write.
4. Make stock mutations atomic with state changes.
5. Fix return stock restoration to original supplier.
6. Block deletion of referenced items/listings.
7. Fix route ordering.

## Priority

- P0: Reservation lifecycle, Excel validation, DB constraints.
- P1: Atomic stock mutations, item/listing deletion guards.
- P2: Route shadowing, stock summary accuracy.

## Estimated Fix Time

- Reservation lifecycle: 1.5–2 weeks.
- Excel validation + constraints: 2–3 days.
- Atomic mutations + deletion guards: 1 week.

## Confidence Level

High. Findings verified by direct code reads.
