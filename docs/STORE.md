# Store: checkout, payments, wallet, trader dues

The Montra store (catalog items priced by the pricing engine) and the cabin
studio orders. This page covers how money moves at checkout and after it.
Every switch below is a row in `system_settings` (admin → الإعدادات), never a
constant. Migration: `backend/prisma/migrations/20261202110000_complete_commerce`.

## Pricing (unchanged)

The customer price stays what the pricing engine computes: at least the dearest
credible supplier (`pricing-engine/`). Nothing in this page changes the price.

## Checkout

1. The cart holds priced items. **Unpriced items** cannot be bought: they are
   posted to the open market (see "Unpriced items").
2. Customer picks a governorate → **shipping estimate** (below).
3. Payment hold: the FULL total or a DEPOSIT (`resolvePaymentHold`, deposit
   settings tab). The customer may pay the hold from the **wallet** first.
4. Whatever the wallet did not cover is paid by **bank transfer / InstaPay**:
   the customer uploads a receipt on the order screen, finance confirms it
   (`/dashboard/order-deposits`), fulfillment is released.

No cash on delivery and no card/mobile-wallet gateway for new orders. Old
orders may still carry `CARD`, `MOBILE_WALLET` or `CASH_ON_DELIVERY` in
`paymentMethod`; the UI label maps for those values are kept for history.

## Payment methods (`backend/src/payments/payment-provider.ts`)

Checkout resolves the requested method through `resolvePaymentProvider()`.
`PAYMENT_PROVIDERS` has one implementation, `BANK_TRANSFER` (returns
`{ kind: 'HOLD' }`: wait for the receipt). Unknown or unregistered methods → 400.
`GET /public/payment-options` returns `methods` (the registered keys) and
`walletEnabled`.

To add a gateway later (owner decision: none for now):
1. implement `PaymentProvider.startPayment()` (return `{ kind: 'REDIRECT', redirectUrl }`);
2. add a webhook that confirms the hold with its own idempotency key and calls
   the same release as a confirmed transfer (`OrdersService.releasePaidOrder` /
   `subOrdersService.createSubOrdersForOrder`);
3. register it in `PAYMENT_PROVIDERS`; clients offer what `methods` lists.
Checkout returns `payment` (the provider's answer) next to the order.

## Shipping estimate (before payment)

`POST /shipping/estimate { items[{itemId,quantity}], destinationSectionId }` (public).
Lines are grouped per expected supplier — the one the pricing engine priced the
line on, which assignment now prefers — and each group is priced by the shipping
class rate table (`shipping_class_rates`) from the supplier's pickup governorate.
Response: `shipments[{index,itemIds,shippingClass,estimate,minCost,maxCost}]`,
`total`, `isEstimate: true`, `label` = «تقديري، يتأكد بعد الشحن». Suppliers are
never named.

- The estimate is stored on the order (`shippingEstimate`, `shippingEstimateDetail`)
  and per sub-order (`deliveryFeeEstimate`). It is not charged: the real fee is
  still set when the supplier ships (shipping invoice, paid to the courier).
- When the final fee is set, `deliveryFeeVariancePct` is stored; above
  `shipping_estimate_warn_pct` (default 25) admins get an alert.
- Admin: `/dashboard/shipping-estimates` (`GET /shipping/admin/estimate-vs-final`)
  and the order page (estimate next to each shipment's fee).

Surfaces: checkout on web (`frontend-client/app/checkout`) and customer app
(`app/shop/checkout.tsx`).

## Wallet pays orders (`orders/order-wallet.ts`)

Setting `wallet_checkout_enabled` (default true).

- At checkout: `useWallet: true` (optional `walletAmount` cap) in `POST /orders`.
  The debit runs inside the checkout transaction: rolled back with it, never
  doubled on retry (idempotency key `order-wallet-pay:<orderId>:<alreadyPaid>`),
  wallet row locked `FOR UPDATE`, no overdraft. A full cover confirms the hold
  on the spot (FULL hold → `PAID`); a partial one leaves the rest as transfer.
- After checkout: `POST /orders/:id/pay-from-wallet { amount? }`.
- Cabin deposit: `POST /cabin/orders/:id/pay-from-wallet` (same rules, key
  `cabin-wallet-pay:…`); a full cover confirms the escrow and starts the factory chain.
- `Order.walletPaidAmount` / `CabinOrder.walletPaidAmount` record the wallet part.
- Pay is refused while a receipt is under review: 400 `RECEIPT_PENDING_REVIEW`;
  nothing left to pay: 400 `NOTHING_TO_PAY`. Clients hide the button in both cases.
- Optional client idempotency key on both pay calls: body `idempotencyKey` or the
  `Idempotency-Key` header (8–80 of `A-Za-z0-9._:-`, else 400 `INVALID_IDEMPOTENCY_KEY`).
  The debit is then keyed `<kind>-wallet-pay:<id>:c:<key>`; a retried tap with
  the same key answers the current state with `replayed: true` and debits nothing.
- Refunds: see "Refunds of held money" below.

## Refunds of held money (`orders/wallet-refund.ts`)

One path per order kind, whoever cancels. Migration `20261202140000_money_hardening`
adds `walletRefundPending` / `walletRefundedAt` to `orders` and `cabin_orders`.

- **Exactly once**: ledger key per order (`cabin-wallet-refund:<id>`,
  `order-wallet-refund:<id>`, `order-deposit-refund:<id>`), credited by actor
  `SYSTEM` so a retry by anyone replays; `walletRefundedAt` marks it done.
- **Same transaction as the cancel** (a failed credit rolls the cancel back), or,
  where the wallet ledger is not at hand, **durable**: `walletRefundPending = true`
  is written with the cancel and a locked cron (every 10 min) finishes it:
  `cabin-wallet-refund-retry` (CabinCommerceService) and
  `retry-pending-wallet-refunds` (DepositHoldExpiryCronService → OrdersService).
- **Cabin** (`cabinWalletRefundDue`): the wallet part goes back when the order is
  cancelled with the deposit PENDING / RECEIPT_SUBMITTED (admin cancel,
  `cancelUnassigned`, factory cancel incl. the legacy factory-first flow), when
  finance records `refund-deposit` (REFUNDED; in the same transaction). Cabin
  deposits can no longer be waived (owner decision 2026-12-01: every cabin
  order pays a deposit; `PATCH /admin/cabin/orders/:id/waive-deposit` → 410
  CABIN_DEPOSIT_WAIVER_DISABLED); WAIVED stays readable on old orders. Never for CONFIRMED (waits for the admin's
  refund/forfeit), FORFEITED or SETTLED. There is no cabin expiry cron.
- **Cabin refund-deposit** answers `walletRefunded` (back in the wallet) and
  `transferRefundDue` (deposit − wallet part): finance transfers ONLY that by bank.
- **Store** (`orderRefundDue`): a cancelled CONFIRMED hold goes back in full
  (wallet part included; hold → REFUNDED, a 100% hold's PAID → REFUNDED); a
  cancelled PENDING / RECEIPT_SUBMITTED / WAIVED hold gives back its wallet part.
  Paths: admin/customer cancel and the deposit-hold expiry cron (all through
  `OrdersService.updateStatus`, in its transaction); the sub-order roll-up
  ("every shipment rejected/cancelled") marks the order pending for the cron.
  Rejecting a receipt moves no money (the wallet part stays applied; the
  customer re-uploads for the rest).

### Waived hold with a wallet part (store orders)

An admin WAIVE keeps the wallet part as **already paid**: the platform holds it
(like a confirmed deposit share), the courier collects `total − walletPaid`
(`amountDueOnDelivery`, `computeSupplierView`), and the supplier/courier view
shows it under «دفع العميل مقدّماً … للمنصة» (`depositHeldByPlatform`); dues are
netted against it like any held money. If the order is cancelled later the
wallet part goes back to the wallet (above).
- Ledger entries use reason `ADJUSTMENT` (payment) / `REFUND` with reference
  `order:<number>` or `cabin:<number>`.

Surfaces: web checkout + order page (`WalletPayCard`) + cabin order page;
customer app checkout + `OrderPaymentCard` (`WalletPayButton`) + cabin order;
admin order-deposits list shows wallet vs transfer.

## Trader dues (`commissions/commission-payments.service.ts`)

«سدّد المستحقات» on an ISSUED/OVERDUE commission invoice:

- `GET /trader/commissions/invoices/:id/pay-options` — amount, bank details,
  money Montra holds for the trader, pending payment, last rejection.
- `POST /trader/commissions/invoices/:id/pay { receiptUrl, reference? }` — one
  receipt pays one payment (`UploadedAsset` claimed exclusively); status
  `PENDING_REVIEW`.
- `POST /trader/commissions/invoices/:id/pay-from-held` — when Montra holds at
  least the invoice total for the trader, the invoice is netted immediately.
- `GET /trader/commissions/payments` — history.
- Admin: `GET /admin/commission-payments`, `POST …/:id/confirm` (marks the
  invoice paid → PAID ledger entry, credit block re-checked), `POST …/:id/reject { reason }`.

Whole invoices only (a free amount against the statement would double count).
409 `PAYMENT_PENDING`: a transfer for this invoice is already under review (the
trader waits). Admin confirm 409 `INVOICE_NOT_PAYABLE`: the invoice was paid or
cancelled meanwhile — reject the payment so the trader is refunded/informed.
Surfaces: trader portal balance → invoice (`PayDuesPanel`), business app
account → invoice (`PayDuesCard`), admin `/dashboard/commissions/payments`.

## One supplier choice (`supplier-selection/`, `orders/priced-supplier.ts`)

One algorithm for every path — see **docs/SUPPLIER_SELECTION.md**: the priced
supplier (the one the price was computed on) first, then the next cheapest
eligible supplier, else the line needs sourcing (admin). No setting turns it
off (`assignment_prefer_priced_supplier` was retired in phase 2B).
`OrderItem.pricedSupplierId/pricedSupplierPrice` and `Order.displayedMargin`
record what the price implied; admin `/dashboard/financial/margins`
(`GET /orders/admin/margin-report`) compares it with the actual margin.

**Price lock** (`lockedUnitCost`): when the sub-order reaches the priced
supplier, it is paid min(price recorded at checkout `pricedSupplierPrice`,
its current listing) — owner decision 2026-12-01. Any other supplier is paid
its current listing. `assignSubOrderToTrader` (and the admin eligible-traders
preview) price lines this way and still refuse a negative margin (400, never
silent); a relock is logged. The supplier's order view shows the locked unit
price with `priceLocked: true` and `agreedPriceLabel` «السعر المتفق عليه وقت الطلب».
The margin report flags `negativeMargin` per order (`totals.negativeMargin`,
filter `?onlyNegative=true`).

**Open-market QUOTA**: the monthly count and the new offer's insert are atomic
(`assertCanSendNew(…, tx)` locks the trader row `FOR UPDATE` inside the creating
transaction), so concurrent offers cannot exceed the quota.

**Wallet subscription purchases** (market + provider, `POST …/subscription`
with `method: WALLET`): optional client idempotency key (body `idempotencyKey`
or `Idempotency-Key` header). Within 10 minutes the same key replays the first
purchase (`replayed: true`, one debit); after that it is refused (409
`IDEMPOTENCY_KEY_REUSED`).

## Cabin

- **Delivery confirmation**: customer taps «استلمت الكابينة»
  (`POST /cabin/orders/:id/confirm-received`; SHIPPED → DELIVERED). After
  `cabin_delivery_dispute_days` (default 3) without a dispute the hourly job
  releases the escrow to the factory. `POST /cabin/orders/:id/dispute { reason }`
  stops it. Admin verification is the fallback: `POST /admin/cabin/orders/:id/resolve-dispute
  { action: RELEASE | KEEP }` (KEEP keeps the release stopped for manual settlement).
  The factory is notified when the customer confirms.
- **Abandoned design reminder**: a DRAFT design with no order after
  `cabin_design_reminder_hours` (default 48, 0 = off) gets one in-app + push
  notice (`metadata.kind = CABIN_DESIGN_REMINDER`, push screen `cabin-designs`)
  with «اطلب الآن» and «اطلب عروض من مصانع».
- «اطلب عروض من مصانع»: `POST /cabin/designs/:id/factory-offers` creates a
  tender draft in service category `cabin-manufacturing` (seeded by the migration).
- Admin conversion funnel: `/dashboard/cabin-orders/conversion` (`GET /admin/cabin/conversion`).

## Unpriced items (manual quote requests removed)

The cart sends its unpriced items as one open-market multi-line request:
`POST /quote-requests/to-market { items, countryCode, notes? }` (sign-in) →
`OpenMarketService.createRequest`. Priced items stay in the cart. The manual
quote requests (Montra priced a cart by hand) are removed; their rows are in
`archive_quote_requests` / `archive_quote_request_items` (docs/ARCHIVE.md). Every
other `/quote-requests` route answers **410** `QUOTE_REQUESTS_RETIRED` for one
release (old app builds).

## Kept for history

- `CARD` / `MOBILE_WALLET` / `CASH_ON_DELIVERY` labels: shown on historical orders.
  The Paymob gateway rows and the unused pricing rules are archived
  (`archive_payment_transactions`, `archive_pricing_rules`, docs/ARCHIVE.md).


## Price lock rule (owner decision 2026-12-01)

The priced supplier is paid the LOWER of its checkout price and its current
listing at assignment (`lockedUnitCost`): raised since checkout → capped at the
checkout price («السعر المتفق عليه وقت الطلب»); lowered since → paid the lower
current price, and Montra keeps the difference. The paid unit is written back to
`order_items.internalSupplierPrice` so the supplier view and reports show it.

## «بدائل مستعملة» (store → used link)

When a product is unavailable for the customer (`stockAvailability.isAvailable` false), its page (storefront
`/items/[slug]`, customer app `shop/item/[id]`) shows «بدائل مستعملة»: up to 6 approved used listings from
`GET /used/alternatives?itemId=&countryCode=` (docs/USED_MARKET.md «ربط المتجر بالمستعمل»). Read-only; the store
code is untouched, and the response has no supplier or seller fields. Click event: `store.used_alternative_clicked`.
