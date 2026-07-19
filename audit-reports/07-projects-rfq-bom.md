# Module Audit Report: Projects, RFQ & BOM

## Executive Summary

The RFQ/project module allows installers to create projects, generate BOMs, receive supplier offers, and accept offers. The ownership checks are correct (installer can only access own projects), but the state machine is incomplete and post-award mutations are not blocked. Concurrent offer acceptance can create duplicate project orders and order-number collisions. Stock is never reserved for project orders. The matching algorithm has correctness issues. These problems can lead to duplicate supplier obligations, overselling, and contract disputes.

## Architecture Review

- **Entities:** `Project`, `ProjectSpecification`, `BillOfMaterialItem`, `SupplierOffer`, `SupplierOfferItem`, `ProjectOrder`, `ProjectOrderItem`, `BomPattern`, `BomPatternItem`.
- **Flow:** Create project → add specs → generate BOM → generate offers → accept offer → create project orders.
- **Composite offers:** Split BOM across multiple suppliers when no single supplier covers all items.

## Business Logic Review

- Project ownership enforced by `installerId`.
- Statuses `PENDING_QUOTES` and `QUOTED` defined but never used.
- `assignedTraderId` is a display-only denormalization for single-supplier awards.
- Matching algorithm scores items but does not compare category correctly.

## Security Review

- No endpoint found that lets one installer see another's project.
- Pre-award matching exposes real `item.id`, enabling disintermediation.
- Any authenticated active user (including TRADER/ADMIN) can create projects.
- Admin `getAllProjects` allows unbounded `limit`.

## Performance Review

- `generateOffers` queries all items and listings for the BOM.
- Composite offer uses greedy set-cover; not cost-optimal.
- Admin `getAllProjects` includes heavy relations with no cap.

## Database Review

- `ProjectOrder` money fields are `Float`.
- No unique constraint on `[projectId, traderId]`; composite offers intentionally create multiple per project but uniqueness is per trader.
- `Project` deletion cascades to active project orders and BOM.

## API Review

- `POST /projects`, `PATCH /projects/:id`, `DELETE /projects/:id`, BOM item mutations, `POST /projects/:id/generate-offers`, `POST /projects/:id/accept-offer`.
- Admin endpoints for listing all projects.

## Code Quality Review

- `matching.service.ts` category score awarded for any category, not matching BOM category.
- `offers.service.ts` greedy algorithm documented but non-optimal.
- Status transitions not enforced.

## Production Risks

1. Post-award project/BOM mutation destroys contract basis.
2. Duplicate project orders from concurrent acceptances.
3. Order-number collisions.
4. Overselling due to no stock reservation.
5. Incorrect matching recommendations.
6. Pre-award item ID leakage.

## Discovered Bugs

### Bug 1: Project Can Be Modified After Ordered
- **Severity:** Critical
- **Location:** `backend/src/projects/projects.service.ts:134-186`
- **Why:** `update()` only checks `installerId`, not `status`. Updates delete/regenerate BOM items even after award.
- **Best solution:** Reject updates if `status === 'ORDERED'` or project orders exist.

### Bug 2: Project Can Be Deleted After Ordered
- **Severity:** Critical
- **Location:** `backend/src/projects/projects.service.ts:188-201`
- **Why:** No status check; cascade deletes active project orders and offer audit trail.
- **Best solution:** Block deletion if ordered or cancelled.

### Bug 3: BOM Item Mutations Allowed After Award
- **Severity:** High
- **Location:** `backend/src/projects/projects.service.ts:203-375`
- **Why:** `addBomItem`, `updateBomItem`, `removeBomItem` do not check status.
- **Best solution:** Add status guard to all three.

### Bug 4: acceptOffer Race → Duplicate Awards
- **Severity:** Critical
- **Location:** `backend/src/projects/projects.service.ts:786-990` (esp. 815)
- **Why:** `projectOrders.length > 0` guard checked outside transaction.
- **Best solution:** Lock project row with `FOR UPDATE` and re-check inside transaction.

### Bug 5: Project Order Number Collisions
- **Severity:** High
- **Location:** `backend/src/projects/projects.service.ts:883-907`
- **Why:** Uses `prisma.projectOrder.count()` to derive sequence.
- **Best solution:** Atomic sequence or `retryOnUniqueCollision`.

### Bug 6: Stock Never Reserved for Project Orders
- **Severity:** Critical
- **Location:** `backend/src/projects/offers.service.ts:107-120`; `backend/src/projects/projects.service.ts:860-878`
- **Why:** Stock checked but not reserved/decremented during offer generation or acceptance.
- **Best solution:** Inside acceptOffer transaction, lock listings, verify effective stock, reserve/decrement.

### Bug 7: Matching Category Score Wrong
- **Severity:** Medium
- **Location:** `backend/src/projects/matching.service.ts:64-66`
- **Why:** Adds score simply because `item.categoryId` exists, without matching BOM category.
- **Best solution:** Compare item category to BOM category.

### Bug 8: Stock Availability Score Aggregates Across Suppliers
- **Severity:** Medium
- **Location:** `backend/src/projects/matching.service.ts:74-80`
- **Why:** Adds score if sum across all suppliers meets quantity; RFQ fulfilled per-line by single supplier.
- **Best solution:** Check any single listing has stock >= quantity.

### Bug 9: Project Status Machine Missing
- **Severity:** Medium
- **Location:** `backend/src/projects/projects.service.ts`, `backend/src/projects/offers.service.ts`
- **Why:** `PENDING_QUOTES`/`QUOTED` never set.
- **Best solution:** Set statuses and validate transitions.

### Bug 10: Pre-Award Item IDs Leak
- **Severity:** Medium
- **Location:** `backend/src/projects/project-privacy.ts:49-65`
- **Why:** Real `item.id` returned in pre-award matching responses.
- **Best solution:** Return opaque per-session matching token.

### Bug 11: Admin getAllProjects Unbounded Limit
- **Severity:** Medium
- **Location:** `backend/src/admin/admin-projects.service.ts:38`
- **Why:** `limit` parsed from query with no maximum; heavy include block can OOM.
- **Best solution:** Cap `take` at 100.

### Bug 12: Any Authenticated User Can Create Project
- **Severity:** Medium
- **Location:** `backend/src/projects/projects.controller.ts:34`; `backend/src/projects/projects.service.ts:39`
- **Why:** Only `JwtAuthGuard` required; service checks `isActive` but not role.
- **Best solution:** Restrict to `CUSTOMER`/`INSTALLER`.

### Bug 13: Composite Offer Markup Uncapped
- **Severity:** Medium
- **Location:** `backend/src/projects/offers.service.ts:71-79`
- **Why:** `project_commission_rate`/`platform_commission_rate` applied with no upper bound.
- **Best solution:** Enforce maximum markup rate.

### Bug 14: Project Order Cancellation Does Not Revert Parent Status
- **Severity:** Medium
- **Location:** `backend/src/projects/project-orders.service.ts:257-333`
- **Why:** Parent project remains `ORDERED` when all project orders cancelled.
- **Best solution:** Cascade status update.

## Recommended Fixes

1. Add status guards to project/BOM mutations and deletion.
2. Lock project row during acceptOffer; reserve stock atomically.
3. Use atomic sequence for project order numbers.
4. Fix matching algorithm category/stock scoring.
5. Use opaque tokens in pre-award responses.
6. Cap admin pagination.
7. Restrict project creation to installer/customer roles.

## Priority

- P0: Post-award mutation, acceptOffer race, stock reservation.
- P1: Order number collisions, matching correctness, item ID leakage.
- P2: Status machine, admin pagination, role restriction.

## Estimated Fix Time

- State machine + post-award guards: 3–4 days.
- acceptOffer atomicity + stock reservation: 1 week.
- Matching fixes: 2–3 days.

## Confidence Level

High. Findings verified by direct code reads.
