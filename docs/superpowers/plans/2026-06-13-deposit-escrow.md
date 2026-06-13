# Deposit Escrow Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cabin deposits flow to the platform's bank account, are held in escrow through manufacturing, and are settled to the manufacturer (deposit − platform dues) after delivery — with a complete, double-entry-safe accounting trail.

**Architecture:** New `DepositEscrowService` in `src/cabin/` owns the deposit state machine and all money-movement records (`DepositTransaction` audit table). Settlement reuses the existing commission machinery: it marks the order's `CommissionRecord` PAID and writes a negative `CommissionLedgerEntry`, exactly mirroring `markInvoicePaid` conventions, so commission invoices can never double-bill. Spec: `docs/superpowers/specs/2026-06-13-deposit-escrow-design.md`.

**Tech Stack:** NestJS + Prisma (MySQL), Jest unit + e2e (real MySQL :3307), Next.js frontends (client/admin/trader).

---

### Task 1: Schema + migration

**Files:**
- Modify: `backend/prisma/schema.prisma` (DepositStatus enum ~L71, CabinOrder ~L1772, new model + enum)
- Create: `backend/prisma/migrations/20260613130000_deposit_escrow/migration.sql` (via `prisma migrate dev`)
- Modify: `backend/src/common/platform-settings.util.ts` (PLATFORM_BANK_DETAILS key)

- [ ] Extend `enum DepositStatus` with `RECEIPT_SUBMITTED`, `SETTLED`, `REFUNDED`, `FORFEITED` (keep existing four).
- [ ] Add `enum DepositTransactionType { RECEIVED SETTLED REFUNDED FORFEITED }`.
- [ ] Add model:

```prisma
// Audit trail for every escrow money movement on a cabin-order deposit.
model DepositTransaction {
  id           String                 @id @default(uuid())
  cabinOrderId String
  cabinOrder   CabinOrder             @relation(fields: [cabinOrderId], references: [id], onDelete: Cascade)
  type         DepositTransactionType
  amount       Float // EGP moved in this transaction
  duesCollected Float  @default(0) // platform dues retained at SETTLED
  reference    String? // bank/InstaPay transfer reference
  receiptUrl   String? // customer receipt image (RECEIVED)
  performedById String // admin user id
  notes        String? @db.Text
  createdAt    DateTime @default(now())

  @@unique([cabinOrderId, type]) // at most one movement of each kind per order
  @@index([type])
  @@map("deposit_transactions")
}
```

- [ ] CabinOrder additions: `depositReceiptUrl String?`, `depositReference String?`, `depositReceiptAt DateTime?`, `depositSettledAt DateTime?`, `cancelledFromStatus String?`, `depositTransactions DepositTransaction[]`.
- [ ] `platform-settings.util.ts`: add `PLATFORM_BANK_DETAILS: "platform_bank_details"` to POLICY_KEYS (JSON string value; no numeric default) + `getJsonSetting(prisma, key)` helper returning parsed JSON or null.
- [ ] Run `npx prisma migrate dev --name deposit_escrow` (dev DB), `npx prisma generate`. Commit.

### Task 2: DepositEscrowService — TDD (the financial core)

**Files:**
- Create: `backend/src/cabin/deposit-escrow.service.ts`
- Create: `backend/src/cabin/deposit-escrow.service.spec.ts`
- Modify: `backend/src/cabin/cabin.module.ts` (provider), `backend/src/cabin/cabin-orders.service.ts` (remove confirmDeposit/waiveDeposit → moved here; keep delegates or update controllers)

Service API (all admin actions take `adminUserId`):

```typescript
submitReceipt(userId, orderId, receiptUrl, reference)   // client: PENDING|RECEIPT_SUBMITTED → RECEIPT_SUBMITTED
confirmDeposit(orderId, adminUserId)                    // RECEIPT_SUBMITTED|PENDING → CONFIRMED, writes RECEIVED tx
rejectReceipt(orderId, adminUserId, reason)             // RECEIPT_SUBMITTED → PENDING, notifies customer
waiveDeposit(orderId, adminUserId)                      // PENDING|RECEIPT_SUBMITTED → WAIVED (moved from cabin-orders.service)
settleDeposit(orderId, adminUserId, reference, notes?)  // CONFIRMED + order DELIVERED → SETTLED (atomic, see below)
refundDeposit(orderId, adminUserId, reference)          // CONFIRMED + order CANCELLED from PENDING → REFUNDED
forfeitDeposit(orderId, adminUserId, reference)         // CONFIRMED + order CANCELLED from ≥CONFIRMED → FORFEITED
listDeposits(filter: { depositStatus? })                // admin work queues
getPaymentDetails()                                     // PLATFORM_BANK_DETAILS setting for client
```

**settleDeposit — single `$transaction`, mirrors `markInvoicePaid` (commission-invoice.service.ts:368-446):**

1. Load order; require `status === 'DELIVERED'`, `depositStatus === 'CONFIRMED'`.
2. Load `commissionRecord` by `cabinOrderId`. Branch on its status:
   - `ACCRUED`: require `margin <= depositAmount` else throw 400 ("dues exceed deposit — settle via commission invoice first"). `payout = depositAmount − margin`, `duesCollected = margin`. Inside tx: set record `PAID` (+`paidAt`, append note "Collected from deposit escrow"), read last ledger entry for `balanceBefore`, create `CommissionLedgerEntry { entryType: 'PAID', amount: -margin, balanceBefore, balanceAfter, commissionRecordId, description }`, set `traderProfile.commissionBalance = balanceAfter`.
   - `PAID` / `WAIVED` / `REVERSED`: dues already handled elsewhere → `payout = depositAmount`, `duesCollected = 0`, **no ledger writes**.
   - `INVOICED`: throw 400 ("commission already invoiced — mark the invoice paid, then settle the deposit") — prevents double counting.
   - Missing record (accrual failed): throw 400 instructing to re-trigger accrual.
3. Create `DepositTransaction { type: 'SETTLED', amount: payout, duesCollected, reference }`; update order `depositStatus: 'SETTLED'`, `depositSettledAt`.
4. After tx (ACCRUED branch only): `commissionService.checkCreditLimit(traderId)` + `traderLedgerService.updateLedgerForPeriod(traderId, startOfMonth(now), endOfMonth(now))` (non-fatal, like markInvoicePaid).
5. Notify manufacturer (Arabic, with breakdown) + log.

**Unit tests (mock Prisma like cabin-orders.service.spec.ts):** every legal/illegal transition per state machine; settle math (40000−17550=22450); clamp throws when margin>deposit; INVOICED throws; PAID branch pays full with no ledger entry; refund requires `cancelledFromStatus === 'PENDING'`; forfeit requires cancelledFromStatus in CONFIRMED/PROCESSING/SHIPPED; double-settle throws; submitReceipt IDOR (other user's order → 404).

### Task 3: Controllers + cancellation wiring

**Files:**
- Modify: `backend/src/cabin/cabin-client.controller.ts` (POST `orders/:id/deposit-receipt` multipart via upload.service pattern + reference in body; GET `payment-details`)
- Modify: `backend/src/cabin/cabin-admin.controller.ts` (reject-receipt, settle-deposit, refund-deposit, forfeit-deposit, GET `deposits?status=`; confirm/waive now call DepositEscrowService)
- Modify: `backend/src/cabin/cabin-manufacturer.controller.ts` (**delete** confirm-deposit endpoint L179-183)
- Modify: `backend/src/cabin/cabin-orders.service.ts` `updateStatus`: when `next === 'CANCELLED'` set `cancelledFromStatus: order.status`; deposit gate at L164 also blocks `RECEIPT_SUBMITTED` (only CONFIRMED/WAIVED/NOT_REQUIRED unlock manufacturing).

- [ ] Notifications (Arabic) on: receipt submitted (→ admins skipped, customer ack), confirmed (customer + manufacturer "العربون محجوز لدى المنصة — يمكنك بدء التصنيع بأمان"), rejected (customer + reason), settled (manufacturer breakdown), refunded/forfeited.

### Task 4: e2e tests

**Files:** Create `backend/test/e2e/deposit-escrow.e2e-spec.ts` (clone setup style from `backend/test/e2e/cabin-manufacturer.e2e-spec.ts`).

- [ ] Happy path: design→order→receipt upload→admin confirm→order CONFIRMED→…→DELIVERED→settle: assert payout math, DepositTransaction rows, CommissionRecord PAID, ledger entry −margin with correct balanceBefore/After, trader commissionBalance decremented, **invoice generation for trader now returns no ACCRUED records** (the double-billing regression test).
- [ ] Cancel before manufacturing → refund path; cancel after CONFIRMED → forfeit path (full amount, zero dues, no ledger writes).
- [ ] Auth: manufacturer hitting old confirm-deposit → 404; manufacturer/customer hitting admin endpoints → 403; customer A uploading receipt on customer B's order → 404.
- [ ] Idempotency: settle twice → 400; confirm twice → no duplicate RECEIVED tx (unique constraint).
- [ ] INVOICED-record settle → 400; ledger-balance invariant: sum of entries == trader.commissionBalance after the whole dance.

### Task 5: financial.service escrow reporting

**Files:** Modify `backend/src/payments/financial.service.ts` + `financial.service.spec.ts`.

- [ ] `getDepositEscrowSummary()`: `{ heldCount, heldTotal }` from CONFIRMED deposits + lifetime `settledTotal/duesCollectedTotal/refundedTotal/forfeitedTotal` from DepositTransaction aggregates. Expose via existing admin financial controller route pattern.

### Task 6: Frontends

- **frontend-client** `app/cabin-orders/[id]/page.tsx` (or wherever order detail lives): when `depositStatus ∈ {PENDING, RECEIPT_SUBMITTED}` show payment card — platform bank details (GET payment-details), amount, receipt upload + reference input → POST deposit-receipt; escrow status timeline (PENDING → بانتظار التحقق → محجوز لدى المنصة → تمت التسوية).
- **frontend-admin** cabin orders: deposit queue filters (RECEIPT_SUBMITTED, CONFIRMED+DELIVERED awaiting settlement), receipt image viewer, confirm/reject (reason), settle dialog showing computed breakdown (deposit, dues, payout) + reference field, refund/forfeit buttons gated by cancelledFromStatus. Settings page: platform bank details editor (SystemSetting).
- **frontend-trader** `app/dashboard/cabin-orders/[id]/page.tsx`: remove confirm-deposit button; show escrow badge + post-settlement breakdown (payout, dues deducted, reference).
- API clients: add endpoints in each app's `lib/api/client.ts`; translations in `lib/i18n/translations.ts` where the app uses them.
- [ ] `npx tsc --noEmit` green in all three apps.

### Task 7: Docs + legal

- [ ] `legal/SUPPLIER_AGREEMENT.md`: escrow holding clause, settlement-after-delivery clause, forfeit-as-compensation clause.
- [ ] `BUSINESS_OVERVIEW.html`: update deposit section + flow diagram (escrow path), per maintenance memory.

### Task 8: Verification

- [ ] Backend: full unit suite + full e2e suite green (real MySQL :3307 per backend-test-framework memory).
- [ ] All three frontends `tsc --noEmit` green.
- [ ] Commit per task; final review of ledger math against spec worked example.
