# Superadmin Purge — Design

**Date:** 2026-09-20
**Status:** Implemented on `feat/superadmin-purge`. Sections marked *(as built)* record where
the implementation corrected the design.
**Scope:** Backend purge engine + admin UI for irreversibly removing traders, users and orders

## Problem

Montra has no way to remove anything substantial. The one existing deletion path,
`TradersService.deleteTrader` (`backend/src/traders/traders.service.ts:910`), clears supplier
listings and reviews and then deletes the `TraderProfile` and `User`. It hard-fails with a foreign
key error the moment the trader has an order, sub-order, invoice, commission record or ledger row —
that is, for every trader who has ever done business. In practice the platform accumulates junk
accounts, test orders and abandoned traders with no way to clear them.

An operator needs to be able to remove a trader, a customer, or an order, together with everything
that hangs off it, without leaving dangling references and without silently destroying data
belonging to a third party.

## Decisions

Settled during brainstorming, 2026-09-20:

1. **Two modes.** `PURGE` hard-deletes; `ANONYMIZE` de-identifies while keeping financial history.
   The operator chooses per operation.
2. **Privilege is a flag, not a role.** `User.isSuperAdmin`, not a `SUPER_ADMIN` enum member.
3. **Targets in v1:** trader/cabin-manufacturer, user/customer, and a standalone order.
   Catalog and content force-delete are explicitly out of scope.
4. **Unsafe conditions warn, they do not block absolutely.** The preview refuses by default and
   lists what is unsafe; `force: true` overrides.
5. **Every hard purge is archived** to a JSON snapshot before deletion, downloadable by the operator.

### Why a flag and not a `SUPER_ADMIN` role

Adding `SUPER_ADMIN` alongside `ADMIN` in `UserRole` would make a superadmin stop being an admin
everywhere else. The backend has 91 `@Roles('ADMIN')` decorators (all fixable with one `RolesGuard`
superset rule) but also **32 hardcoded `user.role === "ADMIN"` comparisons** in auth-critical
services — `orders.controller.ts`, `payments/invoice.service.ts`, `projects/offers.service.ts`,
`returns/returns.service.ts` and others. Several of those govern *data visibility*, not just access:
`offers.service.ts:279` decides whether supplier offers are anonymized before reaching the client.
A missed or wrong edit there leaks supplier identities.

The flag reaches the same privilege separation with zero edits to existing auth code.

### Why ANONYMIZE tombstones rather than detaches

`Order.traderId` and `Invoice.userId` are nullable, but `CommissionRecord.traderId`,
`CommissionInvoice.traderId`, `TraderLedger.traderId` and `CommissionLedgerEntry.traderId` are all
non-null, as is `Order.userId`. There is nothing to point those rows at once the profile is gone.

Two alternatives were rejected: making the columns nullable (a migration touching the money tables,
plus a null branch in every consumer) and reassigning to a shared "deleted trader" profile (which
merges distinct traders' ledgers into one meaningless balance).

The chosen approach keeps the `TraderProfile` and `User` rows and scrubs their identifying fields.
Every foreign key stays valid, every existing query keeps working, no migration touches financial
tables, and the trader's ledger remains separable from any other trader's.

## Schema changes

```prisma
model User {
  isSuperAdmin  Boolean   @default(false)
  anonymizedAt  DateTime?
}

model TraderProfile {
  anonymizedAt  DateTime?
}

enum PurgeTargetKind { TRADER  USER  ORDER }
enum PurgeMode       { PURGE  ANONYMIZE }

model PurgeAudit {
  id               String          @id @default(uuid())
  performedById    String?         // SetNull: the audit outlives the performer
  performedByEmail String          // denormalized, survives the performer's own deletion
  targetKind       PurgeTargetKind
  targetId         String          // no FK — the row it names is gone
  targetLabel      String          // company name / email / order number at time of purge
  mode             PurgeMode
  forced           Boolean         @default(false)
  blockers         Json            // what was overridden, if anything
  counts           Json            // { orders: 14, invoices: 9, commissionRecords: 31, ... }
  snapshot         Json?           @db.LongText  // full subtree; null for ANONYMIZE, which deletes nothing
  createdAt        DateTime        @default(now())

  performedBy User? @relation(fields: [performedById], references: [id], onDelete: SetNull)

  @@index([targetKind, targetId])
  @@index([createdAt])
  @@map("purge_audits")
}
```

*(as built)* `snapshot` is a plain nullable `Json`. MySQL rejects `@db.LongText` on a `Json`
column, and does not need it: the native `JSON` type is already LONGTEXT-backed, so the ceiling is
`max_allowed_packet` rather than `TEXT`'s 64 KB. An oversized snapshot must fail the transaction
loudly rather than truncate — a truncated archive is worse than none, because it looks like a
safety net and isn't.

## Architecture

```
backend/src/superadmin/
  superadmin.module.ts
  superadmin.controller.ts        # 4 endpoints, SuperAdminGuard on all
  purge.service.ts                # orchestration, target-agnostic
  purge-archive.service.ts        # snapshot serialization + retrieval
  targets/
    purge-target.interface.ts
    trader-purge.target.ts
    user-purge.target.ts
    order-purge.target.ts
  dto/
backend/src/common/guards/super-admin.guard.ts
backend/scripts/grant-superadmin.ts
```

### The target abstraction

```ts
interface PurgeTarget<Scope> {
  readonly kind: PurgeTargetKind;
  label(tx: Tx, id: string): Promise<string>;         // for the confirmation check
  collect(tx: Tx, id: string): Promise<Scope>;        // every id in the subtree
  blockers(tx: Tx, scope: Scope): Promise<Blocker[]>;
  snapshot(tx: Tx, scope: Scope): Promise<object>;
  purge(tx: Tx, scope: Scope): Promise<Counts>;
  anonymize(tx: Tx, scope: Scope): Promise<Counts>;
}
```

The orchestrator knows nothing about traders or orders. Adding catalog purge later is a new file
implementing this interface plus one registry entry — not a rewrite. `collect` runs once and its
result feeds blockers, snapshot and deletion, so the preview and the execution cannot disagree about
what is in scope.

`Counts` is keyed by Prisma model name. It is what the audit records and what the UI shows.

### Deletion order

Derived from the actual FK graph in `schema.prisma` (58 `Cascade`, 8 `SetNull`, and ~50 relations
with no `onDelete` — which in Prisma means `Restrict`). Leaf-first, all inside one
`prisma.$transaction`:

```
CommissionLedgerEntry        (restricts CommissionRecord and CommissionInvoice)
CommissionRecord
CommissionInvoice
TraderLedger
DeliveryNote                 (SetNull on order and commissionRecord)
ReturnRequestItem → ReturnRequest   (restricts Order and exchangeOrder)
Invoice
PaymentTransaction
SubOrderItem, SubOrderAssignment → SubOrder
OrderItem, OrderAssignment, Review → Order
ProjectOrderItem → ProjectOrder
SupplierOfferItem → SupplierOffer
SupplierListing              (ListingPriceHistory detaches via SetNull)
CabinDesignSelection → CabinDesign
CabinOrderAssignment, DepositTransaction → CabinOrder
CabinManufacturerOptionPrice, CabinMaterial, CabinFloorOption, CabinDoorStyle, CabinPricingProfile
ItemRequest, TraderSection
TraderProfile
User                         (cascades Favorite, Address, SupportTicket, Notification, ChatConversation)
```

Prisma's own cascades cover part of this, but relying on them alone would produce wrong `Counts` and
an incomplete snapshot. Each level is deleted explicitly so both are accurate.

### References that must be nulled, not followed

The dangerous failure mode is deleting data belonging to someone else because it happens to be
reachable from the target.

- **`Project.assignedTraderId`** — a `Project` is an installer's RFQ. It merely references the
  trader. Purging a trader must null this field, never delete the project.
- **`Order.depositConfirmedBy`** and **`DepositTransaction.performedById`** hold an *admin's* user
  id. Purging that admin must not touch the order or the deposit movement.
- **`ActivityLog.userId` / `.traderId`** are already `SetNull`; audit history survives by design.
- **`ReturnRequest.exchangeOrderId`** can point at an order outside the target's subtree. If the
  referenced order is not in scope, the return is out of scope too.
- Purging a **customer** must not delete orders where they are merely `depositConfirmedBy`.

*(as built)* Two further cases surfaced while tracing the graph:

- **An `Order` names one supplier but may carry sub-orders from several traders.** Deleting the
  order when purging trader A would destroy trader B's fulfilment record and the customer's
  purchase along with it. So a trader is purged *out of* a shared order — its sub-order and
  sub-order invoice go, `Order.traderId` is nulled, and the order itself stands. Only an order
  where the purged trader is the sole supplier is deleted. The preview reports the split as an
  `ORDERS_SHARED` warning.
- **Four columns hold a user id with no foreign key.** `Order.depositConfirmedBy` and
  `WalletTopup.reviewedById` are nullable and are released on purge. `WalletTransaction.createdById`
  and `DepositTransaction.performedById` are *not* nullable: they record who moved money on
  somebody else's record. Blanking them would quietly rewrite a financial audit trail, so the id is
  kept and the preview raises `ACTOR_AUDIT_TRAIL` instead.

Every target's `collect` must be explicit about ownership. A test asserts that purging a trader
leaves a third party's project intact.

### ANONYMIZE semantics

| | Trader | Customer / user |
|---|---|---|
| Deleted | supplier listings, offers, sections, cabin catalog rows, notifications, chat conversations | favorites, addresses, chat conversations, notifications |
| Scrubbed | `companyName → "حساب محذوف #<short id>"`, description/logo/address/phone/tax data → null, `isActive=false`, `anonymizedAt=now()` | `email → deleted-<id>@montralift.invalid`, `name → "حساب محذوف"`, phone → null, `isActive=false`, `anonymizedAt=now()` |
| Untouched | orders, sub-orders, invoices, commission records, commission invoices, trader ledger, delivery notes, returns | orders, invoices, wallet balance and transactions |
| Session kill | `password` set to an unusable random hash, `tokenVersion++` | same |

`tokenVersion++` matters: without it an anonymized user's existing JWT stays valid until expiry.

The email is rewritten rather than nulled because `User.email` is `@unique` and non-null; the
`.invalid` TLD is reserved by RFC 2606 and can never be a real address, so it cannot collide with a
future signup.

## API

All endpoints under `SuperAdminGuard` (`JwtAuthGuard` + `role === 'ADMIN' && isSuperAdmin`).

```
POST /superadmin/purge/preview
  { kind, id, mode }
  → { targetLabel, counts: Record<string, number>, blockers: Blocker[], requiresForce: boolean }

POST /superadmin/purge/execute
  { kind, id, mode, force?, confirmationText }
  → { auditId, counts, archiveAvailable: boolean }   # false for ANONYMIZE

GET  /superadmin/purge/audits?kind=&page=
  → paginated audit list (no snapshot payload)

GET  /superadmin/purge/audits/:id/archive
  → application/json attachment, the stored snapshot
```

`confirmationText` must equal `targetLabel` exactly, checked **server-side**. A UI-only confirmation
is not a control; anyone with a session can call the endpoint directly.

*(as built)* Two requests are refused outright rather than half-served:

- `kind=USER` on a trader's login returns 400 naming the trader profile and pointing at
  `kind=TRADER`. Deleting the user row alone would strand the whole supply-side subtree behind it.
- `mode=ANONYMIZE` on an order returns 400. An order carries no identity of its own — anonymising
  its customer or its trader is those targets' job — and a mode that quietly did nothing would read
  as though it had worked.

Granting the privilege has no endpoint. `backend/scripts/grant-superadmin.ts` is run on the server:

```
npm run superadmin:grant -- <email> [--revoke]      # or, on the server:
node dist/scripts/grant-superadmin.js <email> [--revoke]
```

It refuses an email that is not an `ADMIN`, since `SuperAdminGuard` requires both the role and the
flag — setting it on anyone else would produce an account that looks privileged and is not.

This is deliberate. An admin-panel toggle would let any compromised admin session escalate to a
privilege that can erase the platform.

### Blockers

```ts
type Blocker = {
  code: string;
  severity: 'WARN' | 'BLOCK';
  count: number;
  messageAr: string;
  messageEn: string;
};
```

| Code | Severity | Condition |
|---|---|---|
| `ORDERS_IN_FLIGHT` | BLOCK | orders in any state other than `DELIVERED` or `CANCELLED`. `DELIVERY_FAILED` counts as in-flight — it is a state awaiting resolution, not a terminal one |
| `DEPOSIT_UNSETTLED` | BLOCK | `depositStatus` in `PENDING`, `RECEIPT_SUBMITTED`, `CONFIRMED` — platform is holding customer money in escrow |
| `LEDGER_NONZERO` | BLOCK | `TraderLedger` balance ≠ 0 |
| `COMMISSION_UNPAID` | BLOCK | `CommissionInvoice` in `ISSUED` / `OVERDUE` |
| `WALLET_BALANCE` | BLOCK | `CustomerWallet.balance` > 0 |
| `RETURNS_PENDING` | BLOCK | `ReturnRequest` in a non-terminal state |
| `ORDERS_SHARED` | WARN | *(as built)* orders also carrying another trader's sub-order; they are detached, not deleted |
| `FOREIGN_COMMISSION_HISTORY` | WARN | *(as built)* commission records belonging to the supplying trader that go with the customer's or order's deletion |
| `ACTOR_AUDIT_TRAIL` | WARN | *(as built)* money movements on other people's records that name this user through a non-nullable, unkeyed column |

`requiresForce` is true when any `BLOCK` is present. `WARN` is displayed but never gates.
Whatever was overridden is recorded verbatim in `PurgeAudit.blockers`, so a later investigation can
see exactly what the operator chose to ignore.

Purge performs **no compensating transactions** — no stock restore, no refund, no ledger closing
entry (decision 4: warn, don't reverse). The blockers exist so the operator settles those through
the normal screens first. This is stated in the UI copy.

## Admin UI

`frontend-admin/app/dashboard/settings/danger-zone/` — a superadmin-only page, hidden from
navigation when `isSuperAdmin` is false, plus a "منطقة الخطر" card on the trader, user and order
detail pages that deep-links into it with the target prefilled.

Flow: choose target → preview (counts table, blockers with severity styling) → choose mode →
type the target's exact name → confirm. On success: counts summary and a download button for the
archive.

Arabic-first, Egyptian professional register, consistent with the rest of the admin panel. Purge is
styled unmistakably destructively; Anonymize is presented as the safe default and listed first.

## Testing

Unit (`jest`):
- `SuperAdminGuard`: `ADMIN` without the flag → denied on every endpoint; `isActive: false` → denied.
- Blocker computation for each condition, including the boundary cases (balance exactly 0,
  order exactly `DELIVERED`).
- Anonymize scrubbing: asserts identity fields cleared, `tokenVersion` incremented, financial
  columns byte-identical before and after.
- `confirmationText` mismatch → rejected before any write.

E2E (real MySQL, per the existing harness on port 3307):
- Seed a trader with a full subtree — orders, sub-orders, order items, assignments, delivery notes,
  invoices, commission records, a commission invoice, ledger entries, a return, a cabin order with
  deposit transactions — then purge and sweep **every table** for rows still referencing the
  deleted ids. This "no orphans" sweep is the test that actually proves the design; it should be
  written first and fail loudly.
- Third-party safety: a `Project` assigned to the purged trader but owned by another installer
  survives with `assignedTraderId = null`.
- Anonymize: platform commission and ledger totals are unchanged afterwards, the login no longer
  works, and a previously issued JWT is rejected.
- Blocker enforcement: purge with an in-flight order → 409 without `force`, succeeds with it, and
  the audit records `forced: true` with the blocker list.
- Archive round-trip: snapshot contains every deleted row; downloading returns valid JSON.

## Rollout

1. Schema migration, `SuperAdminGuard`, grant script, `PurgeAudit`, preview endpoint with no
   execution path — safe to deploy on its own.
2. Trader target (both modes) + the no-orphans sweep.
3. User target.
4. Order target.
5. Admin UI.

Each phase is independently deployable. Nothing destructive ships before its no-orphans test passes.

## Out of scope

- Catalog and content force-delete (items, listings, categories, brands, banners, blogs,
  activity logs). Deferred by decision; the `PurgeTarget` interface is what makes adding them cheap.
- Restore-from-archive. The archive is for inspection and manual recovery; an automated re-insert
  path is a separate problem.
- Scheduled or bulk purges. Every operation is one operator, one target, one confirmation.
