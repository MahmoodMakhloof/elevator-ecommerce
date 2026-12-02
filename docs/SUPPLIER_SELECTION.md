# One supplier selection (reorg phase 2B)

Exit criterion of phase 2 (money): **one** way to decide which supplier
fulfils a store order line. Code: `backend/src/supplier-selection/`
(`supplier-selection.ts` = the pure rules, `supplier-selector.ts` = loads
listings + policy and runs them). Specs: `supplier-selection.spec.ts`,
`sub-orders/sub-orders.service.spec.ts`, `orders/orders.service.spec.ts`
(planner).

Scope: store (parts) orders — `Order` → `SubOrder`. Cabin orders
(`cabin/cabin-assignment.service.ts`, factory chain with offers and timeouts)
and the open market (customer picks the trader) are different products and
are not touched.

---

## 1. Before — every path that chose a supplier

| # | Path | Trigger | Rule | Gates |
|---|---|---|---|---|
| 1 | `OrdersService.planSuppliersForOrder` | checkout (reserves stock) | priced supplier if viable (flag `assignment_prefer_priced_supplier`), else **one supplier for the whole cart** with the lowest Σ(price + listing shipping), else **greedy cover** (most items, then cheapest), else cheapest per item | active + verified, free stock (`stock − reservedStock`), cost ≤ customer price. **No** reliability, credit or coverage gate |
| 2 | `SubOrdersService.createSubOrdersForOrder` → `groupWithPreferredSuppliers` | order confirmed / deposit settled / reconciliation cron | reserved supplier, else priced supplier (same flag), else `createOptimalSubOrdersGrouping` (greedy: most items per trader, tie cheaper) | active + verified, physical stock, credit limit, reliability, staleness. **No** coverage, **no** price ceiling. Lines the greedy pass could not place were **left out of every sub-order** unless *no* line had a supplier |
| 3 | `assignParkedSubOrders` (fulfillment reconciliation cron, 30 min) | unassigned CONFIRMED sub-orders | `createOptimalSubOrdersGrouping`, only if one trader takes all — **no priced-first** | as #2 |
| 4 | `confirmSubOrdersForOrder` / `assignConfirmedSubOrders` → `findBestTraderForSubOrder` | payment confirmation (`createAssignmentsForOrder`), assignment-timeout cron | **weighted score**: availability (acceptance/stock/completion rates, `availability_*_weight`) × `assignment_availability_weight` + distance × `assignment_distance_weight` + price × `assignment_price_weight` | active + verified, stock, coverage (trader_sections). **No** reliability / credit gate, **no** priced-first |
| 5 | `acceptSubOrder` / `rejectSubOrder` → `createNextSubOrder` → `findTraderWithMostAvailability` | trader accept / reject | "most availability": item count × `assignment_availability_weight` + score × `assignment_quality_weight` | as #2 |
| 6 | `createSubOrdersWithMostAvailabilityStrategy`, `…BestPerItemStrategy`, `handleRejectionWithMostAvailabilityStrategy`, `processUnassignedItems*`, `assignRemainingItems*`, `findNextTraderForSubOrder`, `findTradersForItemsUsingBestPerItem` (`assignment_strategy`) | — | best-per-item / single trader / hybrid | — |
| 7 | Admin `POST /sub-orders/:id/assign`, `/reassign`, list `GET /sub-orders/:id/available-traders` | admin | any trader with stock for every item; list sorted by raw `supplierScore` | active + verified, stock, margin ≥ 0 |
| 8 | Per-item legacy assignment | — | removed in phase 1 | — |

Reachability: #5 and #6 had **no caller** — the accept/reject routes were
removed when assignment became "forced" (a sub-order is ACCEPTED the moment
it is assigned, stock decremented), so `acceptSubOrder`/`rejectSubOrder` and
everything below them were dead code (≈2,900 lines). #4's timeout trigger
never fires for new data either (nothing creates a PENDING assignment with a
deadline, see §5). Live paths: #1, #2, #3, #4 (payment confirmation), #7.

Four different answers to "who supplies this line": priced-first (#1/#2),
cheapest whole cart / greedy cover (#1/#2/#3), weighted availability-distance-
price (#4), most availability (#5) — plus inconsistent gates (checkout ignored
reliability and coverage; #4 ignored reliability and credit; #2/#3 ignored
coverage).

## 2. After — one algorithm

`selectSuppliers(lines, candidates, policy)` per line:

1. **Persisted decision** — the line's checkout reservation
   (`OrderItem.reservedSupplierId`), while that supplier is still eligible.
   It is this algorithm's own earlier result (stock is held there), so
   honouring it is idempotency, not another rule.
2. **Priced supplier** — `OrderItem.pricedSupplierId`, the supplier whose
   listing set the customer price, paid `lockedUnitCost` = min(checkout price,
   current listing).
3. **The one fallback** — the next cheapest **eligible** supplier for the line
   (unit cost ascending). Ties, in order: a supplier already chosen for another
   line of the same order (one shipment fewer) → higher reliability → higher
   effective listing score (`supplierScore` × reliability, halved when the
   listing is older than `listing_stale_days`) → supplier id (deterministic).
4. **Needs sourcing** — nobody eligible: the line waits on ONE unassigned
   sub-order (`traderId = null`, CONFIRMED) for an admin; the reconciliation
   cron retries it.

**Eligible** = every gate passes (checked in this order; the first failure is
reported):

| Gate | Kind | Rule |
|---|---|---|
| `EXCLUDED` | hard | not excluded for this sub-order (timed out on / rejected it) |
| `INACTIVE` | hard | supplier `isActive` and `isVerified` |
| `NO_STOCK` | hard | `stock − reservedStock (+ this line's own reservation on it) ≥ quantity` |
| `ABOVE_PRICE` | hard | unit cost ≤ line ceiling (checkout: customer price or pro ceiling; later: `OrderItem.price`) — Montra never sells below cost |
| `OUT_OF_COVERAGE` | soft | destination zone not switched off in the supplier's `trader_sections` (no row = delivers everywhere, unchanged rule) |
| `LOW_RELIABILITY` | soft | `reliabilityScore ≥ reliability_min_score` |
| `CREDIT_LIMIT` | soft | `commissionBalance <` effective credit limit |

**Group form** (`rankSuppliersForGroup`) — when one supplier must take a whole
existing sub-order (parked retry, confirmed/timeout reassignment, admin list):
suppliers with a listing for every line; eligible first; priced supplier of
every line first; then the fallback order on the totals.

### Every path now

| Path | Uses |
|---|---|
| Checkout `planSuppliersForOrder` | `select` with destination coverage; a needs-sourcing line that some supplier passes the **hard** gates for is planned there as a stock **hold** (`needsSourcing: true`) so the stock is reserved and the order is accepted; no hard-eligible supplier → checkout refused (as before, message now MSA with the product name) |
| `createSubOrdersForOrder` | `select`; one sub-order per chosen supplier, assigned with its reason; needs-sourcing lines → one unassigned sub-order |
| `assignParkedSubOrders` | `rankForGroup`; assigns only to an eligible top candidate |
| `assignConfirmedSubOrders` (payment confirmation, timeout cron) | `rankForGroup`, excluding suppliers that timed out on / rejected that sub-order |
| Admin candidates `GET /sub-orders/:id/available-traders` | `rankForGroup`; lists hard-eligible suppliers with `rank`, `recommended`, `eligible`, `selectionReason`, `reasonLabel {ar,en}`, `skips [{code, ar, en}]` (+ the old `traderCost`, `platformMargin`, `avgScore`, `isCurrent`) |
| Admin `POST /sub-orders/:id/assign` / `reassign` | **explicit audited override**, not an algorithm: any supplier passing the hard checks in `assignSubOrderToTrader` (active, verified, stock, total margin ≥ 0); recorded as `MANUAL` with the admin's reason |

`order_assignment_mode = manual` is now honoured by the live paths (it was
only read by dead code): sub-orders are still grouped by the selector's
recommendation, but nobody is auto-assigned and the parked retry is off.

### Why a supplier was chosen — stored and shown

`SubOrderAssignment.selectionReason` (`PRICED | FALLBACK | MANUAL`) and
`selectionNote` (admin's reason for MANUAL) — migration
`20261204200000_supplier_selection_reason` (additive, NULL for older rows).
Activity log `assigned` metadata carries both.

| Surface | Shows |
|---|---|
| frontend-admin order page | badge per sub-order: «صاحب السعر المعروض للعميل» / «بديل: أرخص مورّد مؤهَّل متاح» / «إسناد يدوي من الإدارة» (note as tooltip); unassigned: «يحتاج توفير مورّد» (`selection` on admin sub-order payloads) |
| frontend-admin assign / reassign dialog | candidates in selection order, «اختيار النظام» on the recommendation, reason label, soft gates failed («غير مؤهَّل تلقائيًا: …»); a reason is now required for a manual assign |
| frontend-admin margin report | explains the rule (the "prefer priced supplier" switch is gone) |
| frontend-trader order page, business app (trader mode) order screen | `assignmentReason` → «أُسند إليك لأن سعرك هو الذي بُني عليه سعر البيع» / «…لأنك أنسب مورّد متاح لهذا الطلب» / «أسندت إدارة المنصة هذا الطلب إليك» (never names other suppliers) |
| Customer surfaces | nothing: supplier choice is internal (`selection` is stripped from customer payloads) |

## 3. Settings

Kept: `order_assignment_mode`, `listing_stale_days`, `reliability_min_score`,
`credit_limit_default_egp`. Unregistered (nothing reads them any more; stored
rows untouched): `assignment_strategy`, `assignment_prefer_priced_supplier`,
`assignment_availability_weight`, `assignment_distance_weight`,
`assignment_price_weight`, `assignment_quality_weight`,
`availability_acceptance_weight`, `availability_stock_weight`,
`availability_completion_weight`. Their seed rows were removed.

## 4. Behaviour changes (flagged)

1. **Fallback = cheapest per line**, not "fewest suppliers / cheapest whole
   cart". A cart whose priced suppliers cannot take every line may now be
   split across more suppliers when that is cheaper (ties still prefer a
   supplier already in the order). Listing `shippingCost` no longer enters
   the choice (shipping is priced per shipment at ship time).
2. **Gates are the same everywhere.** Checkout now applies reliability,
   credit limit and coverage (before: none); payment-confirmation assignment
   now applies reliability and credit (before: none); sub-order creation now
   applies coverage and the per-line price ceiling (before: none).
3. **Needs sourcing is explicit.** Lines without an eligible supplier always
   land on an unassigned sub-order. Bug fixed: before, when *some* lines had a
   supplier, the rest were silently left out of every sub-order.
4. **Other orders' reservations are respected** after checkout: a fallback
   supplier's free stock is `stock − reservedStock` (before: physical stock,
   which could take units reserved for another order).
5. `order_assignment_mode = manual` now stops automatic assignment on the live
   paths (before: ignored).
6. Payment-confirmation assignment (`assignConfirmedSubOrders`) is priced-first
   instead of the weighted availability/distance/price score.
7. The admin candidate list is ordered by the selector (was raw score) and
   also lists soft-gated suppliers (flagged) so an override is informed.
8. A manual admin assignment is recorded as `MANUAL` (+ reason); the admin app
   asks for the reason.
9. Removed dead code: `acceptSubOrder`, `rejectSubOrder` (no route since
   forced assignment), `createNextSubOrder*`, the most-availability /
   best-per-item / hybrid strategies, `findBestTraderForSubOrder` and its
   weight readers, `calculateTimeout`.

Default behaviour that is unchanged: priced supplier first; price lock
min(checkout, listing); forced assignment (stock decremented on assign);
idempotent sub-order creation; every assignment commit (assignment row,
sub-order state, order-item paid price, stock decrement / reservation
conversion) in one transaction with the order row locked.

## 5. Sub-order accept timeout

The plan assumed a hard-coded 30-minute accept timeout to move into settings.
Finding: store sub-orders have **no accept step** — assignment is forced
(ACCEPTED + stock decremented at once) and the trader accept/reject routes
were removed. Nothing writes a PENDING assignment with `timeoutAt`, so the
30-minute `calculateTimeout()` had no caller (docs/SETTINGS.md already
records that `supplier_accept_timeout_minutes` lost its consumers in phase 1).
It was deleted rather than registered as a setting that changes nothing.
The timeout cron (`ScoreRecalcCronService.handleSubOrderTimeoutCheck`) still
handles any legacy PENDING row and reassigns through the selector. If the
owner wants traders to accept/decline again, that step and the
`supplier_accept_timeout_minutes` key (domain `store`) come back together.
