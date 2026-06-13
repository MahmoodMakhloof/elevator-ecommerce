# Deposit Escrow for Cabin Orders — Design Spec

**Date:** 2026-06-13
**Status:** Approved by owner (chat session)

## Problem

Cabin deposits (default 40% of total) currently flow customer → manufacturer directly, outside the platform. The manufacturer self-confirms receipt (conflict of interest), the platform has no proof in disputes, and there is zero accounting trail. Platform dues (price spread + banded supplier commission) are accrued at delivery as a receivable the platform must later collect from the manufacturer.

## Decision (owner-approved)

- Deposit is paid to the **platform's bank account** and **held for the entire manufacturing period** (maximum protection for both customer and manufacturer).
- After delivery is confirmed, the platform pays the manufacturer **payout = depositAmount − dues**, where `dues = (total − manufacturerPrice) + bandedSupplierCommission(manufacturerPrice)` — i.e. the existing `CommissionRecord.margin`. Dues are thereby collected up-front from the deposit instead of being chased post-delivery.
- Remaining 60% stays **COD: customer → manufacturer directly at delivery** (unchanged).
- Cancellation **before manufacturing starts** (order still PENDING): full refund to customer.
- Cancellation **after manufacturing starts** (order CONFIRMED or later): deposit is **forfeited to the manufacturer in full** as compensation (no dues deducted — no completed sale, no commission). Platform absorbs the transfer fee.
- Deposit receipt confirmation becomes **admin-only** (manufacturer's confirm-deposit endpoint removed — money is now in the platform's account, only the platform can verify).
- No online payment gateway (out of scope; manual bank transfer / InstaPay + admin verification). The state machine is gateway-ready for later.

### Worked example (validated with owner)

Cabin total 100,000 EGP, manufacturerPrice 85,000, banded commission 3% → 2,550.
Deposit 40,000 held by platform. Customer pays 60,000 COD at delivery.
Dues = 15,000 spread + 2,550 commission = 17,550. Payout = 40,000 − 17,550 = 22,450.
Manufacturer nets 60,000 + 22,450 = 82,450 = manufacturerPrice − supplierCommission ✓ (fixed supplier net preserved).

## DepositStatus state machine

```
NOT_REQUIRED                          (deposits disabled / 0%)
PENDING ──────────► RECEIPT_SUBMITTED ──────► CONFIRMED ─────► SETTLED
   │   ▲ (admin rejects receipt:           (admin verified      (after DELIVERED:
   │   └── back to PENDING)                 funds arrived;       payout transferred,
   │                                        mfg may start)       dues collected)
   │
   ├──► WAIVED (admin, exceptional — unchanged)
   │
CONFIRMED + order cancelled while order PENDING  ──► REFUNDED  (full refund to customer)
CONFIRMED + order cancelled after CONFIRMED      ──► FORFEITED (full deposit → manufacturer)
```

- `RECEIPT_SUBMITTED` (new): customer uploaded transfer receipt image + reference number.
- `CONFIRMED`: now means "funds verified in platform account, held in escrow". Admin-only.
- `SETTLED` (new): payout executed post-delivery; dues collected from deposit.
- `REFUNDED` (new), `FORFEITED` (new): terminal cancellation outcomes; admin records the outbound transfer reference.
- Existing manufacturing gate unchanged: order cannot move to CONFIRMED until depositStatus is CONFIRMED or WAIVED.
- Refund/forfeit also possible from RECEIPT_SUBMITTED? No — funds aren't verified yet; admin either confirms (then refunds) or rejects the receipt back to PENDING.

## Financial correctness (the critical part)

**Single source of truth:** money movements are recorded in a new `DepositTransaction` audit table; platform dues continue to live exclusively in `CommissionRecord` + `CommissionLedgerEntry`.

1. **Settlement is transactional and atomic.** In one Prisma transaction:
   - Verify order is DELIVERED, depositStatus is CONFIRMED, commission accrued.
   - Create `DepositTransaction { type: SETTLED, amount: payout, reference }`.
   - Mark `CommissionRecord` status → `PAID` (paidAt = now, paymentReference = deposit settlement) so the monthly `CommissionInvoice` generator (which selects ACCRUED records) can never bill it again — **no double-billing**.
   - Create `CommissionLedgerEntry { entryType: PAID, amount: −margin }` and decrement trader `commissionBalance` — preserving the balanceBefore/balanceAfter invariant chain.
   - Set depositStatus → SETTLED.
2. **Payout formula:** `payout = depositAmount − commissionRecord.margin`. Guard: if `margin > depositAmount` (deposit percent lowered or extreme pricing), payout is clamped to 0 and the remainder stays as a normal ACCRUED receivable (partial PAID ledger entry for the covered portion is NOT split — instead the record stays ACCRUED and nothing is marked paid; admin sees a warning and settles via the normal invoice path). Keep it simple and impossible to double-count.
3. **Refund (pre-manufacturing cancel):** `DepositTransaction { type: REFUNDED, amount: depositAmount }`. No commission exists yet (accrual only on DELIVERED) → no ledger interaction.
4. **Forfeit (post-start cancel):** `DepositTransaction { type: FORFEITED, amount: depositAmount }` to manufacturer. No commission accrual (order never DELIVERED) → no ledger interaction.
5. **Receipt (RECEIVED):** `DepositTransaction { type: RECEIVED, amount: depositAmount, reference, receiptUrl }` written when admin confirms.
6. **Idempotency:** every transition validates the current state inside the transaction; settle/refund/forfeit on an already-terminal status throws 400. Unique partial constraint: one SETTLED/REFUNDED/FORFEITED transaction per order.
7. **Reporting:** `financial.service` gains deposit-aware figures: platform-held escrow total (CONFIRMED deposits), and cabin dues collected-from-deposit appear through the existing PAID ledger entries (no schema change to reports' invariants). Customer invoices: cabin orders have none today — unchanged (explicitly out of scope).

## Schema changes

```prisma
enum DepositStatus { NOT_REQUIRED PENDING RECEIPT_SUBMITTED CONFIRMED SETTLED REFUNDED FORFEITED WAIVED }

enum DepositTransactionType { RECEIVED SETTLED REFUNDED FORFEITED }

model DepositTransaction {
  id            String   @id @default(uuid())
  cabinOrderId  String
  cabinOrder    CabinOrder @relation(...)
  type          DepositTransactionType
  amount        Float
  reference     String?   // bank/InstaPay transfer reference
  receiptUrl    String?   // customer-uploaded receipt (RECEIVED)
  duesCollected Float     @default(0)  // margin collected at SETTLED
  performedById String    // admin user
  notes         String?
  createdAt     DateTime  @default(now())
  @@unique([cabinOrderId, type])   // one terminal tx of each type per order
}

// CabinOrder additions
depositReceiptUrl  String?
depositReference   String?
depositReceiptAt   DateTime?
depositSettledAt   DateTime?
```

New `SystemSetting` key `PLATFORM_BANK_DETAILS` (JSON: bankName, accountName, accountNumber, iban, instapay) shown to customers on the pay-deposit screen.

## API changes

**Client (`/cabin`):**
- `POST /cabin/orders/:id/deposit-receipt` — multipart upload (reuses upload.service image validation) + reference number → RECEIPT_SUBMITTED. Allowed from PENDING or RECEIPT_SUBMITTED (re-upload).
- `GET /cabin/payment-details` — platform bank details from settings.

**Admin (`/admin/cabin`):**
- `PATCH orders/:id/confirm-deposit` — existing, now requires RECEIPT_SUBMITTED (or PENDING for cash-in-hand edge), writes RECEIVED transaction.
- `PATCH orders/:id/reject-deposit-receipt` — back to PENDING with reason (notifies customer).
- `PATCH orders/:id/settle-deposit` — body: transfer reference; runs atomic settlement above.
- `PATCH orders/:id/refund-deposit` / `forfeit-deposit` — cancellation outcomes, with reference.
- `GET deposits?status=` — work queues (awaiting verification / awaiting settlement).
- `waive-deposit` unchanged.

**Manufacturer (`/cabin/manufacturer`):**
- `confirm-deposit` endpoint **removed**.
- Order detail now exposes deposit escrow status + (after settlement) payout breakdown.

Cancellation flow (`updateStatus → CANCELLED`) routes the deposit: order PENDING → refund path; order ≥ CONFIRMED → forfeit path. Cancellation itself doesn't auto-move money — it flags the deposit for admin refund/forfeit action (admin records the actual transfer).

## Notifications (Arabic, existing pattern)

- Customer: receipt received / deposit confirmed ("تم تأكيد استلام العربون لدى المنصة — جاري بدء التصنيع") / receipt rejected / refund executed.
- Manufacturer: deposit secured ("العربون محجوز لدى المنصة — يمكنك بدء التصنيع بأمان") / settlement paid with breakdown / forfeit compensation paid.

## Frontend

- **frontend-client** cabin order detail: payment instructions card (platform bank details), receipt upload + reference field, escrow status timeline.
- **frontend-admin** cabin orders: deposit queues (verification, settlement), receipt viewer, confirm/reject/settle/refund/forfeit actions with computed payout breakdown shown before settling.
- **frontend-trader** (manufacturer) cabin order detail: replace confirm-deposit button with escrow status badge + settlement breakdown after payout.

## Testing

TDD. Unit (cabin-orders/deposit service, settlement math incl. clamp case, state machine — every illegal transition) + e2e (full lifecycle happy path; cancel-before/cancel-after; double-settle idempotency; IDOR: manufacturer cannot confirm/settle; ledger balance invariant after settlement; commission invoice generation excludes deposit-settled records).

## Docs/legal

- `legal/SUPPLIER_AGREEMENT.md`: escrow clause + forfeit-compensation clause.
- `BUSINESS_OVERVIEW.html`: deposit flow section + diagram update.

## Out of scope

Online payment gateway; client invoices for cabin orders; partial-dues split settlement; reliability-score-based payout timing (possible future upgrade).
