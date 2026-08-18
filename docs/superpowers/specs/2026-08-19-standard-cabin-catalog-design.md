# Standard Cabin Catalog, Manufacturer Price Books & Auto-Assignment

**Date:** 2026-08-19
**Status:** Approved — implementing
**Supersedes:** the manufacturer-first flow in `2026-08-13-admin-cabin-manufacturers-design.md`

## Problem

Today every cabin manufacturer invents their own materials, floors and door styles
(`CabinMaterial`, `CabinFloorOption`, `CabinDoorStyle`, all keyed by `manufacturerId`).
The customer must **pick a manufacturer first**, then design inside that one catalog.
Consequences:

- Prices are not comparable — two manufacturers' "stainless" are different rows.
- The customer carries a sourcing decision they are not equipped to make.
- `CabinOrder.manufacturerId` is fixed at submit. A manufacturer who cannot build
  the job has no way to refuse, and the platform has no way to reassign.

## Decisions

| # | Decision | Choice |
|---|---|---|
| 1 | Price shown when manufacturers differ | **Scored winner**, not cheapest |
| 2 | Refusal cost protection | **Buffer built into the customer price up front** by pricing the whole fallback chain |
| 3 | Buffer rule | **Cover the worst cost in the top-4 chain** |
| 4 | Catalog shape | **Option library + standard cabin models** |
| 5 | Assignment timing | **After the deposit is confirmed** |
| 6 | Manufacturer exclusives | **None — standard catalog only** |
| 7 | Catalog modelling | **Generic option-group engine** (groups are data, not code) |

## Section 1 — Data model

### New enums

```
CabinPricingBasis     FLAT | PER_SQM_WALL | PER_SQM_CEILING | PER_SQM_FLOOR | PER_DOOR | PER_CBM
CabinSelectionMode    SINGLE | MULTI
CabinAssignmentState  NOT_STARTED | OFFERING | ASSIGNED | ESCALATED
```

### Admin-owned standard catalog (ADMIN writes; everyone else reads)

- **`CabinOptionGroup`** — a category of choice.
  `code` (unique), `name`/`nameAr`, `pricingBasis`, `selectionMode`, `isRequired`,
  `sortOrder`, `isActive`.
  `pricingBasis` lives on the **group**, not the option, so a group is priced the
  same way for every manufacturer and only the rate varies. This is what makes
  cross-manufacturer comparison meaningful.
- **`CabinOption`** — one standard option inside a group.
  `groupId`, `code`, `name`/`nameAr`, `image`, `specs Json`, `sortOrder`,
  `isActive`, unique `(groupId, code)`.
- **`CabinModel`** — a standard cabin preset.
  `code`, `name`/`nameAr`, `description`/`descriptionAr`, `heroImage`, `images Json`,
  default `widthMm`/`depthMm`/`heightMm`, `defaultDoorPlacements Json`, `capacityKg`,
  `personCount`, `sortOrder`, `isActive`.
- **`CabinModelOption`** — the preset's default picks. `modelId`, `optionId`, unique pair.

### Manufacturer-owned price book

- **`CabinManufacturerOptionPrice`** — `manufacturerId`, `optionId`,
  `price Decimal(19,4)` (unit implied by the group's `pricingBasis`), `isOffered`,
  `leadTimeDaysDelta`, unique `(manufacturerId, optionId)`.
- **`CabinPricingProfile`** — reused unchanged, plus `maxOpenOrders Int` for the
  capacity term in scoring.

No price row, or `isOffered = false`, makes the manufacturer **ineligible** for any
design using that option. That is the entire eligibility rule.

### Design becomes manufacturer-blind

- `CabinDesign.manufacturerId` → **nullable**, unset for all new designs.
- `wallMaterialId` / `ceilingMaterialId` / `floorOptionId` / `doorStyleId` are replaced
  by **`CabinDesignSelection`** (`designId`, `groupId`, `optionId`) so `MULTI` groups work.
- New `modelId String?` records which preset the design started from.

### Order carries the chain

`CabinOrder` gains:

- `manufacturerId` → **nullable**; nobody is assigned until the chain resolves.
- `assignmentState CabinAssignmentState`.
- `chainSnapshot Json` — the frozen chain `[{manufacturerId, cost, score}]`, computed
  once at order placement.
- `total` — the locked customer price (worst cost in chain + markup). Set at placement,
  never recomputed.
- `manufacturerPrice` / `platformMarkup` — set **on acceptance** from the accepting
  manufacturer's frozen cost.

**`CabinOrderAssignment`** mirrors the proven `OrderAssignment` shape:
`cabinOrderId`, `manufacturerId`, `score`, `quotedCost`, `attemptOrder`,
`status` (PENDING/ACCEPTED/REJECTED/TIMEOUT), `assignedAt`, `respondedAt`,
`timeoutAt`, `rejectionReason`.

### Retired

`CabinMaterial`, `CabinFloorOption`, `CabinDoorStyle` — dropped after the data
migration in Section 5. Historical orders do not need them: `CabinOrder.configSnapshot`
is already an immutable JSON copy of the selections and breakdown.

## Section 2 — Pricing engine

`CabinPricingService.quote()` changes from "price against one manufacturer" to
"price against the market".

1. **Validate the design against the admin catalog.** Every active `isRequired` group
   has a selection; every selected option is active and belongs to its group; `SINGLE`
   groups have exactly one pick; dimensions inside global admin bounds.

2. **Build the eligible set.** A manufacturer qualifies only if: `isCabinManufacturer`
   and `isActive`; has an active `CabinPricingProfile`; the dimensions fit *their*
   bounds; their price book covers **every** selected option with `isOffered = true`;
   not `creditBlocked`; open cabin orders `< maxOpenOrders`.

3. **Cost per candidate** — what the platform would pay them:

   ```
   volume   = W·D·H            floorArea   = W·D
   wallArea = 2(W+D)·H         ceilingArea = floorArea        (metres)

   cost = basePrice
        + pricePerCubicMeter · volume
        + pricePerExtraDoor  · max(0, doorCount − 1)
        + Σ optionPrice × multiplier(group.pricingBasis)
            FLAT→1   PER_SQM_WALL→wallArea   PER_SQM_CEILING→ceilingArea
            PER_SQM_FLOOR→floorArea   PER_DOOR→doorCount   PER_CBM→volume
   ```

   All money is Decimal through `money.util`. No float arithmetic on money.

4. **Score.** Each metric normalised 0–1 across the candidate set, higher is better.
   Weights come from `SystemSetting`, exactly as the existing supplier weights do.

   | Metric | Normalisation | Setting key | Default |
   |---|---|---|---|
   | price | `(maxCost − cost)/(maxCost − minCost)` | `cabin_weight_price` | 0.45 |
   | reliability | `reliabilityScore / 100` | `cabin_weight_reliability` | 0.20 |
   | lead time | inverse-normalised `leadTimeDays + max(option deltas)` | `cabin_weight_leadtime` | 0.15 |
   | capacity | `1 − openOrders/maxOpenOrders` | `cabin_weight_capacity` | 0.10 |
   | rating | `rating / 5` | `cabin_weight_rating` | 0.10 |

   When every candidate shares a metric value the normalised term is 1 for all, so a
   single-candidate market does not divide by zero.
   Ties break by cost ascending then id, so quotes are deterministic and testable.

5. **Build the chain.** Top `cabin_chain_size` (default 4) by score, admitting only
   candidates whose cost is within `cabin_chain_max_spread_percent` (default 15%) of
   the winner's cost.

   The spread cap exists because worst-cost pricing has a sharp edge: a 4th candidate
   40% pricier than the winner would inflate the customer price on *every* quote to buy
   insurance that is rarely used. Beyond the cap the chain is simply shorter.

6. **Customer price.**

   ```
   total = round2( worstCost × (1 + cabin_commission_rate/100) )
   ```

   The platform's standard cabin rate is used, never a manufacturer's VIP override —
   the customer price must not depend on who wins. A VIP override changes only the
   accrual on acceptance, which lands in the platform's margin.

7. **Response is manufacturer-blind.** Total, currency, per-group breakdown (computed
   from the price-setting candidate so the lines sum exactly to the total), and an
   estimated lead time taken as the **max** across the chain so the promise holds no
   matter who accepts. No manufacturer name, no per-manufacturer cost, no chain size.
   The full chain is returned internally to the order service and frozen into
   `chainSnapshot`.

8. **Failure modes are explicit.** Zero eligible manufacturers returns 422 naming what
   excluded everyone ("no manufacturer offers Gold Mirror PVD", "no manufacturer builds
   at 2600mm width") so the configurator can tell the customer which choice to change.
   A chain of length 1 is allowed but flagged: it has no fallback, so a refusal
   escalates straight to admin.

The engine is recomputed server-side at placement and is authoritative. A
client-supplied price is never trusted.

## Section 3 — Assignment chain

Mirrors `SupplierAssignService` + the `handleTimeoutCheck` cron, which already
implement this pattern for part orders. No second mechanism is invented.

**Trigger.** `DepositEscrowService.confirmDeposit()` (and `waiveDeposit()`) call
`CabinAssignmentService.startChain(orderId)` after the deposit transaction commits.
Orders whose deposit is `NOT_REQUIRED` start the chain at placement instead.

**Offer.** Creates `CabinOrderAssignment` with `attemptOrder = 1`, `manufacturerId` and
`quotedCost` taken from `chainSnapshot[0]`, `timeoutAt = now + cabin_assign_timeout_hours`
(default 24). Order moves to `assignmentState = OFFERING`. The manufacturer is notified.

**Accept** — `PATCH /cabin/manufacturer/orders/:id/accept`. Inside a transaction with
`SELECT … FOR UPDATE` on the assignment row: re-verify the assignment is still `PENDING`
and unexpired, mark `ACCEPTED`, set `order.manufacturerId`,
`manufacturerPrice = quotedCost`, `platformMarkup = total − quotedCost`,
`assignmentState = ASSIGNED`, and move the order `PENDING → CONFIRMED`.

**Commission accrual is unaffected.** It already fires on `DELIVERED`
(`CabinOrdersService.updateStatus` → `accrueCabinOrderCommission`), which is
necessarily after acceptance, so `manufacturerPrice` and the margin are known by
the time it runs. No change is needed there.

**Refuse** — `PATCH /cabin/manufacturer/orders/:id/reject` with a reason. Marks
`REJECTED`, increments `totalRejections`, applies the same `reliabilityScore` penalty
the supplier path uses, then advances the chain.

**Timeout.** A 5-minute cron mirroring `handleTimeoutCheck`: locks each expired
`PENDING` row, marks it `TIMEOUT`, advances the chain. Timeout is treated as a refusal
for scoring, as it is for suppliers.

**Advance.** Walk `chainSnapshot` to the next member with no assignment row yet,
re-verifying it is still eligible (active, not credit-blocked, has capacity). Skipped
members get a `SKIPPED` row so the audit trail shows why. When the chain is exhausted,
`assignmentState = ESCALATED` and admin is notified. The customer's price never changes.

**Admin override.** An escalated order can be assigned manually to any manufacturer
from the admin dashboard, which shows the resulting margin — including a negative one —
so the override is a deliberate, informed act. The rescue target has usually already
refused, so this updates their existing assignment row rather than adding a second
one (a manufacturer may hold only one row per order).

**Cancelling an untaken order.** Deferring assignment creates a state the old flow
did not have: a funded order that no manufacturer has accepted. Cancellation
normally comes from the assigned manufacturer, and there is none, so without a
dedicated path the deposit could never be refunded. `POST /admin/cabin/orders/:id/cancel`
covers exactly that window — it withdraws the live offer and records
`cancelledFromStatus = PENDING`, which is what the refund path keys off. Once a
manufacturer has accepted, cancelling is theirs to do through the status route.

**Acceptance is the confirmation.** Accepting an offer moves the order straight to
`CONFIRMED`; there is no separate manufacturer-confirms step any more, because
taking the job *is* that step. One consequence worth stating: `CONFIRMED` counts as
"manufacturing started" for the deposit policy, so the refundable window is now
precisely "before any factory accepted", which is the admin-cancel path above.

## Section 4 — UI surfaces

**Admin** (`frontend-admin`)
- New `/dashboard/cabin-catalog` — manage option groups, options within a group, and
  standard models with their default picks. This is the page that did not exist before.
- `/dashboard/cabin-orders` gains an assignment panel (chain, attempts, who refused and
  why) and an escalation queue for exhausted chains.
- Weights, chain size, spread cap and timeout are exposed in platform settings.

**Trader** (`frontend-trader`) — `/dashboard/cabin-catalog` is rewritten from
"invent your own options" into a **price book**: grouped rows of standard options, each
with a price input in the unit the group's `pricingBasis` implies and an offer toggle.
Coverage is shown per group ("11 of 12 priced") because an unpriced option silently
costs the manufacturer every order using it. `/dashboard/cabin-orders` gains
Accept/Refuse on offered orders with the deadline visible.

**Client** (`frontend-client`) — the manufacturer step is removed. Step 1 becomes
"start from a standard model or design from scratch", step 2 configures against the
standard catalog, step 3 reviews a manufacturer-blind price. `cabinDesign.store` drops
`selectedManufacturerId` and loads one global catalog instead of a per-manufacturer one.

## Section 5 — Migration

1. Additive migration first: create all new tables, add nullable columns, backfill
   `assignmentState = ASSIGNED` for existing orders (they already have a manufacturer).
2. Seed the standard catalog with the four groups matching today's shape
   (`WALL_MATERIAL` PER_SQM_WALL, `CEILING_DESIGN` PER_SQM_CEILING, `FLOOR_MARBLE`
   PER_SQM_FLOOR, `DOOR_STYLE` PER_DOOR).
3. Promote existing per-manufacturer options into `CabinOption`, de-duplicated by
   normalised name within a group, and convert each manufacturer's old row into a
   `CabinManufacturerOptionPrice` pointing at the promoted option.
4. Drop `CabinMaterial`, `CabinFloorOption`, `CabinDoorStyle` and the four `*Id` columns
   on `CabinDesign` in a second migration, after the backfill is verified.
5. `DRAFT` designs are ephemeral — their selections are cleared rather than mapped.
   `SUBMITTED` designs are untouched; their orders read from `configSnapshot`.

Production seeding follows the existing rule: the deploy never seeds catalog data, so
the promotion script is run explicitly against prod after deploy.

## Section 6 — Testing

Unit (Jest, mocked Prisma):
- pricing basis multipliers, one test per `CabinPricingBasis`
- eligibility exclusions: missing price, `isOffered=false`, dimension bounds,
  credit-blocked, at capacity
- score normalisation including the single-candidate and all-equal cases
- chain construction: size cap, spread cap, deterministic tie-break
- customer price equals worst-cost + standard rate; breakdown sums to total
- accept sets cost/markup and accrues commission exactly once
- refuse and timeout advance to the next member; exhausted chain escalates

E2E (real MySQL): full flow — admin seeds catalog, two manufacturers price it,
customer designs and orders, deposit confirmed, first manufacturer refuses, second
accepts, customer price unchanged and margin still positive.
