# Module Audit Report: Prisma Schema & Database

## Executive Summary

The Prisma schema is the financial backbone of Montra Lifts, yet it uses IEEE-754 `Float` for every monetary column and lacks database-level constraints for inventory and financial invariants. This creates systemic precision drift, enables negative stock/prices, and allows data-integrity violations that application code cannot fully prevent. Before processing hundreds of millions of EGP, the schema must be hardened with `Decimal` types, `CHECK` constraints, and corrected unique indexes.

## Architecture Review

- **ORM:** Prisma 5.x with MySQL 8.
- **Money representation:** `Float`/`DOUBLE` everywhere (orders, wallets, commissions, listings, cabin orders, invoices, ledgers).
- **Soft deletes:** Not implemented; rows are hard-deleted with `onDelete: Cascade`.
- **Reservation pattern:** `SupplierListing.reservedStock` exists but is unused by fulfillment code.
- **Transaction boundaries:** Relied on application-level Prisma transactions; DB constraints are weak.

## Business Logic Review

- Stock should never be negative; the schema allows it.
- Wallet balances must reconcile to the cent; `Float` makes this impossible at scale.
- Commissions and invoices must be immutable financial records; schema uses mutable `Float` totals.
- A single supplier listing per item/supplier is enforced (`@@unique([itemId, supplierId])`), which is correct.

## Security Review

- No DB-level authorization (expected with Prisma + app RBAC).
- `passwordResetToken` is stored plaintext; should be hashed.
- `PaymentTransaction.paymobTransactionId` lacks unique constraint → replay risk.
- `WalletTransaction.topupId` is `@unique` nullable; MySQL allows multiple NULLs, but intent is one transaction per top-up.

## Performance Review

- Most FKs have single-column indexes.
- Missing composite indexes for common query patterns: `Order(userId, createdAt)`, `CommissionRecord(traderId, status, accruedAt)`, `WalletTransaction(walletId, reason, createdAt)`.
- `Notification` has separate indexes on `userId`, `traderId`, `read`, `type`, `createdAt` but no composite `(userId, read, createdAt)` for the inbox query.

## Database Review

### Foreign Keys
- Most relations have explicit FKs and `onDelete` rules.
- `Order.traderId` is nullable even though many fulfillment flows assume a supplier exists.
- `Project.assignedTraderId` is nullable but no business rule documents when it may be null.

### Unique Constraints
- `OrderItem @@unique([orderId, itemId])` with nullable `itemId` is fragile; Prisma/MySQL allows multiple NULLs.
- `CommissionRecord @@unique([subOrderId])`, `@@unique([projectOrderId])`, `@@unique([cabinOrderId])` with nullable FKs — Prisma enforces uniqueness across NULLs in MySQL? Actually MySQL allows multiple NULLs in unique indexes, so these constraints do not prevent multiple ACCRUED records with NULL FKs. The comment acknowledges this and relies on app-level enforcement.
- `DepositTransaction @@unique([cabinOrderId, type])` prevents multiple movements of the same kind per order, which may be too restrictive for partial refunds but prevents duplicates.

### Nullable Fields
- `Order.traderId`, `OrderItem.itemId`, `SubOrder.traderId` are nullable while business logic expects them to be set after assignment.
- `Review.orderId`, `Review.itemId`, `Review.traderId` are all nullable; a review can exist with no target.
- `Notification.userId` and `traderId` both nullable; no check that at least one is set.

### Decimal vs Float
**Critical:** Every money field is `Float`. Examples:
- `Order.total`, `Order.shippingCost`, `Order.tax`, `Order.depositAmount`
- `SupplierListing.supplierPrice`, `SupplierListing.shippingCost`
- `SubOrder.total`, `SubOrder.internalPrice`, `SubOrder.adminMargin`, `SubOrder.shippingCost`
- `CommissionRecord.supplierPrice`, `sellingPrice`, `margin`, `priceMargin`, `supplierCommission`, `reversedAmount`
- `CustomerWallet.balance`
- `WalletTransaction.amount`, `balanceBefore`, `balanceAfter`
- `WalletTopup.amount`
- `CabinOrder.total`, `manufacturerPrice`, `platformMarkup`, `depositAmount`
- `Invoice.subtotal`, `platformFee`, `vatAmount`, `total`
- `TraderProfile.commissionBalance`, `creditLimit`, `defaultCommissionRate`, `customCommissionRate`

`Float` cannot exactly represent decimal values; aggregation drift will occur.

### Composite Indexes
- Missing: `@@index([userId, createdAt])` on `Order`.
- Missing: `@@index([traderId, status, accruedAt])` on `CommissionRecord`.
- Missing: `@@index([walletId, reason, createdAt])` on `WalletTransaction`.
- Missing: `@@index([itemId, supplierId, status])` on `SupplierListing` (exists as unique on first two only).

### Cascade Rules
- `Item` deletion cascades to `OrderItem`, `SubOrderItem`, `ProjectOrderItem`, `ReturnRequestItem`, `BillOfMaterialItem`. This destroys historical orders if an item is deleted.
- `Project` deletion cascades to `ProjectOrder`, `BillOfMaterialItem`, `SupplierOffer`, destroying active supplier orders.

### Soft Delete Consistency
- No soft-delete pattern. Historical records can be permanently removed.

### Duplicate Record Risks
- Order numbers, return numbers, project order numbers, cabin order numbers, delivery note numbers, and invoice numbers are generated by read-then-increment patterns and can collide under concurrency.

### Transaction Boundaries
- Application-level `$transaction` is used, but DB isolation level is default (Repeatable Read in MySQL). Serializable or explicit `FOR UPDATE` is needed for financial mutations.

## API Review

N/A — this module covers the schema only.

## Code Quality Review

- Schema is well-commented and organized.
- Enums are appropriate.
- Mix of Arabic and English comments is acceptable for an Egypt-market product.

## Production Risks

1. Financial precision drift due to `Float`.
2. Negative stock/prices allowed at DB level.
3. Historical data loss via cascade deletes.
4. Duplicate financial records due to weak unique constraints.
5. Missing composite indexes causing slow queries at scale.

## Discovered Bugs

### Bug 1: Money Stored as Float
- **Severity:** Critical
- **Location:** `backend/prisma/schema.prisma`, models `Order`, `SubOrder`, `OrderItem`, `SupplierListing`, `CommissionRecord`, `CustomerWallet`, `WalletTransaction`, `WalletTopup`, `CabinOrder`, `Invoice`, `TraderProfile`.
- **Why:** IEEE-754 floats introduce rounding errors. After millions of EGP in transactions, wallet balances, commission ledgers, and invoices will drift from reality. Tax/VAT filings become unreliable.
- **Reproduce:** Accrue commission for many orders, then call `walletService.reconcile()` or `traderLedgerService.verifyLedgerBalance()`; tolerances > 0.01 mask drift.
- **Root cause:** Schema chose `Float` for all monetary values.
- **Best solution:** Migrate all money columns to `Decimal(19,4)` (or store integer piastres). Use a decimal library (`decimal.js`) for arithmetic.
- **Code changes:**
  ```prisma
  model Order {
    total    Decimal @db.Decimal(19, 4)
    tax      Decimal @default(0) @db.Decimal(19, 4)
    // ...
  }
  ```

### Bug 2: Negative Stock Allowed
- **Severity:** Critical
- **Location:** `backend/prisma/schema.prisma` line 1006 (`SupplierListing.stock`, `SupplierListing.reservedStock`).
- **Why:** No `CHECK` constraint; bugs or race conditions can produce negative inventory, leading to overselling.
- **Reproduce:** Two concurrent `updateMany` decrement operations without `gte` guard.
- **Root cause:** Missing DB constraint.
- **Best solution:** Add SQL `CHECK` constraints and use guarded `updateMany`.
- **Code changes:**
  ```sql
  ALTER TABLE supplier_listings
    ADD CONSTRAINT stock_nonnegative CHECK (stock >= 0),
    ADD CONSTRAINT reserved_stock_nonnegative CHECK (reservedStock >= 0),
    ADD CONSTRAINT reserved_not_exceeds_stock CHECK (reservedStock <= stock);
  ```

### Bug 3: OrderItem Unique Constraint on Nullable FK
- **Severity:** High
- **Location:** `backend/prisma/schema.prisma` line 737 (`@@unique([orderId, itemId])`).
- **Why:** `itemId` is nullable. MySQL allows multiple NULLs in a unique index, so duplicate `(orderId, NULL)` rows are possible.
- **Reproduce:** Create multiple `OrderItem` rows for the same order with `itemId = null`.
- **Root cause:** Unique constraint on nullable column.
- **Best solution:** Make `itemId` non-nullable or remove unique constraint and enforce at app level.

### Bug 4: Missing Composite Indexes for Common Queries
- **Severity:** Medium
- **Location:** `Order`, `CommissionRecord`, `WalletTransaction`, `Notification` models.
- **Why:** Common list queries filter by owner + status + date; single-column indexes cause index merge or full scans.
- **Reproduce:** Load customer order history with 100k+ orders.
- **Root cause:** Indexes designed per-field rather than per-query.
- **Best solution:** Add composite indexes based on actual query patterns.

### Bug 5: Cascade Delete Destroys Order History
- **Severity:** High
- **Location:** `backend/prisma/schema.prisma` `Item`, `Project`, `Category` relations.
- **Why:** Deleting an item or project removes historical order line items and offers.
- **Reproduce:** Delete an `Item` that appears in past orders.
- **Root cause:** `onDelete: Cascade` on operational/historical relations.
- **Best solution:** Block deletion of referenced items/projects or implement soft deletes.

### Bug 6: Password Reset Token Stored Plaintext
- **Severity:** High
- **Location:** `backend/prisma/schema.prisma` line 227 (`passwordResetToken String? @unique`).
- **Why:** DB leak exposes all pending reset tokens.
- **Reproduce:** Read `users.passwordResetToken` from backup.
- **Root cause:** Token not hashed at rest.
- **Best solution:** Store SHA-256 hash of token.

## Recommended Fixes

1. Migrate all money fields to `Decimal(19,4)`.
2. Add `CHECK` constraints for stock, prices, percentages, and non-negative balances.
3. Add composite indexes for owner+date queries.
4. Replace cascade deletes with soft deletes or deletion guards.
5. Hash password reset tokens.
6. Make `PaymentTransaction.paymobTransactionId` unique.
7. Use atomic sequence tables/counters for order/invoice/return/delivery-note numbers.

## Priority

1. Decimal migration — P0 (blocks production).
2. CHECK constraints — P0.
3. Composite indexes — P1.
4. Soft delete / cascade fixes — P1.
5. Token hashing — P1.

## Estimated Fix Time

- Schema migration + code updates for Decimal: 2–3 weeks (requires touching nearly every service and DTO).
- CHECK constraints + indexes: 2 days.
- Soft delete / cascade audit: 1 week.

## Confidence Level

High. Findings are based on direct schema inspection and confirmed by code reads.
