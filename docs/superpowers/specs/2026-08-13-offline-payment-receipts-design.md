# Offline Payment via Transfer Receipts

**Date:** 2026-08-13
**Status:** Approved, ready for implementation

## Goal

Remove every online payment path from the platform. Customers pay cash on
delivery or by bank transfer; a bank-transfer customer attaches a photo of the
transfer receipt, and an admin approves it from the admin dashboard before the
order is released to a supplier.

No card processing, no payment gateway, no webhook from a payment provider.

## Why

The business does not want to hold a payment-gateway relationship or process
cards. Money arrives in the platform's bank account by transfer; the platform
verifies it by eye and releases the order. The verification step already exists
for wallet top-ups and cabin-order deposits — this extends the same pattern to
regular orders and deletes the card path.

## Decisions

| Question | Decision |
|---|---|
| Checkout options | `CASH_ON_DELIVERY` and `BANK_TRANSFER` (receipt upload) |
| Who approves a receipt | Admin only |
| Paymob code | Deleted; `CARD` and `MOBILE_WALLET` retired from the enum |
| Transfer amount | Customer chooses: full order total, or the deposit portion |

## Data model

`depositStatus` on `Order` already means *"has the platform got the money it
needs before releasing fulfillment."* Whether that money is 25% or 100% is
carried by `depositPercent`. Bank transfer is therefore modeled as a deposit of
100%, which lets the existing admin queue, settle path, and fulfillment release
carry the new flow unchanged.

Four new nullable columns on `Order`, mirroring `CabinOrder.depositReceiptUrl`:

```prisma
paymentReceiptUrl            String?   // uploaded receipt image
paymentReceiptRef            String?   // bank / InstaPay transfer reference
paymentReceiptAt             DateTime? // when the customer submitted it
paymentReceiptRejectedReason String?   // set when an admin rejects
```

No new enum values are needed: `DepositStatus` already has `PENDING`,
`RECEIPT_SUBMITTED`, `CONFIRMED`, and `WAIVED`.

### Checkout outcomes

| Choice | depositPercent | depositStatus at placement | On admin CONFIRM |
|---|---|---|---|
| COD, under the tiered cap | 0 | `NOT_REQUIRED` | n/a — order confirms immediately (unchanged) |
| COD, over the cap | `order_deposit_percent` | `PENDING` | fulfillment released; `paymentStatus` stays `PENDING` (balance on delivery) |
| Bank transfer, deposit amount | `order_deposit_percent` | `PENDING` | fulfillment released; `paymentStatus` stays `PENDING` |
| Bank transfer, full amount | `1.0` | `PENDING` | fulfillment released **and** `paymentStatus = PAID` |

An order over the COD cap always requires money up front, whichever method the
customer picks. Bank transfer for the full total is the replacement for what the
card option used to do.

### Lifecycle

```
PENDING ──customer uploads receipt──> RECEIPT_SUBMITTED
                                        ├─ admin CONFIRM ─> CONFIRMED
                                        ├─ admin WAIVE   ─> WAIVED
                                        └─ admin REJECT  ─> PENDING (+ reason)
```

Reject returns the order to `PENDING` with `paymentReceiptRejectedReason` set so
the customer can upload a corrected receipt. `CONFIRM` and `WAIVE` both release
fulfillment, exactly as `settleDeposit` does today.

## API

**New — customer, must own the order**

`POST /orders/:id/payment-receipt`
```
{ receiptUrl: string, reference?: string }
```
Stores the receipt and moves `PENDING` → `RECEIPT_SUBMITTED`. Rejects the call
if `depositStatus` is anything other than `PENDING`. The file itself is uploaded
through the existing upload endpoint (`apiClient.uploadReceipt`), same as wallet
top-ups — this endpoint only records the resulting URL.

**Extended — admin only**

`PATCH /orders/:id/deposit` — the action union grows from `CONFIRM | WAIVE` to
`CONFIRM | WAIVE | REJECT`, with an optional `reason` required for `REJECT`.
The guard in `OrdersService.settleDeposit` widens to accept both `PENDING` and
`RECEIPT_SUBMITTED`. When confirming an order whose `depositPercent >= 1`, it
also calls the existing idempotent `releasePaidOrder` to set `paymentStatus = PAID`.

`GET /orders/pending-deposit` — includes `RECEIPT_SUBMITTED` orders and returns
`paymentReceiptUrl`, `paymentReceiptRef`, and `paymentReceiptAt` so the admin can
inspect the receipt without a second request.

`releasePaidOrder` survives the Paymob deletion unchanged; it is simply invoked
by an admin action now instead of by a provider webhook.

## Removals

Backend:
- `src/payments/paymob.controller.ts`, `paymob.service.ts`,
  `dto/create-paymob-payment.dto.ts`, `paymob.webhook.security.spec.ts`
- Their registration in `src/payments/payments.module.ts`
  (`InvoiceService` and `FinancialService` stay)
- The `isCardPayment` branches in `src/orders/orders.service.ts`
  (lines ~268-288 and ~457)

Tests:
- `e2e/tests/paymob-webhook-security.spec.ts`

Frontend:
- `frontend-client/app/payment/page.tsx` (the iframe host)
- `createPaymobPayment` in `frontend-client/lib/api/client.ts`
- The `CARD` option in `frontend-client/app/checkout/page.tsx`
- Card-payment copy in `frontend-client/components/how-it-works/AfterYouOrder.tsx`

Config:
- `PAYMOB_API_KEY`, `PAYMOB_INTEGRATION_ID`, `PAYMOB_IFRAME_ID`,
  `PAYMOB_HMAC_SECRET` from `.env.example`, `backend/.env.example`,
  `backend/.env.test`, and `.env.production.example`

Schema migration, in this order inside one migration. Three models carry the
`PaymentMethod` enum — `Order`, `ProjectOrder`, and `CabinOrder`:
1. For each of those three tables:
   `UPDATE <table> SET paymentMethod='BANK_TRANSFER' WHERE paymentMethod IN ('CARD','MOBILE_WALLET')`
2. Drop `CARD` and `MOBILE_WALLET` from the `PaymentMethod` enum

`PaymentTransaction.paymentMethod` is a free-text `String?` documented as
"e.g. CARD, WALLET", not the enum. It is historical audit data and is left
untouched — no code branches on its value.

Any live Paymob credentials in the production `.env` become inert once the module
is gone; they should be removed from the server file during the next deploy.

## UI

**Client — checkout** ([app/checkout/page.tsx](../../../frontend-client/app/checkout/page.tsx))

Two methods: cash on delivery, and bank transfer. Choosing bank transfer reveals
the platform's bank/InstaPay details and — when a deposit applies to the order —
a toggle between paying the full total and paying just the deposit. Arabic and
English copy both updated. The customer is told a receipt will be needed and that
an admin confirms it before the order ships.

The bank details come from the existing `platform_bank_details` setting
(`POLICY_KEYS.PLATFORM_BANK_DETAILS`), already read by `WalletTopupService` and
rendered by `WalletTopUpCard`. The checkout response returns the same
`companyAccount` object so the display component is shared, not duplicated. No
new setting is introduced.

**Client — order detail**

A receipt card modeled on
[WalletTopUpCard.tsx](../../../frontend-client/components/wallet/WalletTopUpCard.tsx):
file picker → upload → submit, then a status line. When the receipt is rejected
the reason is shown and the picker re-enables.

**Admin — new page** `frontend-admin/app/dashboard/orders/receipts`

The `pending-deposit` endpoint has no UI today; this builds it, patterned on
[dashboard/wallet/page.tsx](../../../frontend-admin/app/dashboard/wallet/page.tsx).
Each row shows the order, the amount expected, the receipt image, and the
reference, with Confirm / Reject / Waive actions. Reject prompts for a reason.

## Testing

Test-driven throughout — specs first for each state transition.

Unit (`backend/src/orders/*.spec.ts`):
- Receipt submission from `PENDING` succeeds; from any other status is rejected
- Non-owner cannot submit a receipt for someone else's order
- `CONFIRM` from `RECEIPT_SUBMITTED` releases fulfillment
- `CONFIRM` with `depositPercent >= 1` also sets `paymentStatus = PAID`
- `CONFIRM` with a partial deposit leaves `paymentStatus = PENDING`
- `REJECT` returns the order to `PENDING`, records the reason, and does not
  release fulfillment
- `WAIVE` still behaves as it does today

E2E (real MySQL test DB on 3307):
- Full path: place a bank-transfer order → upload → submit → admin confirms →
  order `CONFIRMED`, sub-orders exist
- Reject → resubmit → confirm
- `PATCH /orders/:id/deposit` is admin-only (403 for customer and trader)
- `GET /orders/pending-deposit` surfaces receipt fields

Type checking: `tsc --noEmit` across `backend`, `frontend-client`,
`frontend-admin`, and `frontend-trader` — the `PaymentMethod` enum change will
surface any missed reference.

Regression: the existing orders and deposit e2e suites must stay green, since
this widens rather than replaces `settleDeposit`.

## Follow-up

`BUSINESS_OVERVIEW.html` describes the payment flow and needs its prose and
diagrams updated once this lands.
