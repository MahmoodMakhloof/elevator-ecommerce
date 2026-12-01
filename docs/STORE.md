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
- Refunds: an unconfirmed hold that is cancelled refunds the wallet part to the
  wallet (`*-wallet-refund:<id>`); a confirmed deposit follows the existing
  refund rules (it goes back to the wallet in full).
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
Surfaces: trader portal balance → invoice (`PayDuesPanel`), business app
account → invoice (`PayDuesCard`), admin `/dashboard/commissions/payments`.

## One supplier choice (`orders/priced-supplier.ts`)

Setting `assignment_prefer_priced_supplier` (default true). Checkout planning
and sub-order creation try, per line, the supplier the price was computed on;
if it cannot take the line (stock, gates, ceiling) the older strategies decide.
Rejections and timeouts keep the existing reassignment flows.
`OrderItem.pricedSupplierId/pricedSupplierPrice` and `Order.displayedMargin`
record what the price implied; admin `/dashboard/financial/margins`
(`GET /orders/admin/margin-report`) compares it with the actual margin.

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

## Unpriced items (manual quote requests retired)

`POST /quote-requests` answers **410** `QUOTE_REQUESTS_RETIRED`. The cart sends
its unpriced items as one open-market multi-line request:
`POST /quote-requests/to-market { items, countryCode, notes? }` (sign-in) →
`OpenMarketService.createRequest`. Priced items stay in the cart. Existing quote
requests stay readable: `/quote-requests/access`, accept/decline, `/mine`, admin.

## Not removed (still reachable)

- `PricingRule` model / `pricing_rules` table: no code reads it; dropping the
  table needs a destructive migration, left for a cleanup release.
- `CARD` / `MOBILE_WALLET` / `CASH_ON_DELIVERY` labels: shown on historical orders.
- `QuoteRequestsService.submit` and the quote-request tables: history and specs.
