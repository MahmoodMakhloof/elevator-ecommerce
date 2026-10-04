# Deferred shipping with a separate shipping invoice — design

Date: 2026-10-05
Status: approved in chat, pending spec review

## Problem

Checkout currently adds a server-side *estimated* shipping cost to the order total, and
the deposit/FULL transfer amount is computed on that total. The supplier later picks a
shipment size, which reprices shipping, but it is capped at the estimate and the
overflow becomes an admin escalation. Customers pay for an estimate; Montra absorbs
mistakes.

Separately: a customer who paid the whole order by transfer prints the invoice and it
says «غير مدفوعة».

## Decisions (from the owner)

1. Checkout charges **products only**. It tells the customer that shipping is set later
   and paid on delivery.
2. The **supplier picks the shipment size** (SMALL / MEDIUM / LARGE / VERY_LARGE) at the
   «تم الشحن» step — required. The **price comes from the platform's existing rate
   table** (`shipping_class_rates`: per-governorate [min,max] per class, interpolated by
   distance from the supplier's pickup section) via `calculateClassShippingCost`. No new
   settings.
3. Shipping is paid **at delivery, to the courier**, on a **separate shipping invoice**,
   one per shipment (sub-order).
4. **All shipping money belongs to the supplier**: no commission, no platform dues, no
   margin. Pure pass-through. The invoice is Montra-branded (customers never see
   suppliers) and is a record of the charge.
5. Old orders are not migrated (pre-launch data is disposable).

## Design

### Data

- `SubOrder` gains:
  - `deliveryFee Decimal? @db.Decimal(19,4)` — null until the supplier picks a size.
  - `deliveryFeeSetAt DateTime?`
- The existing `SubOrder.shippingClass` stores the picked size.
- New orders: `Order.shippingCost = 0`, `SubOrder.shippingCost = 0`. Because these stay
  0, every existing consumer that treats shipping as part of the customer total
  (`computeSupplierView` deposit share, commission return reversals,
  `invoice-data.util`, delivery notes) keeps working unchanged with no shipping in it.
- `Invoice`:
  - New `invoiceType = "SHIPPING"`, linked by `subOrderId` + `userId`, with
    `orderId = null`. That avoids the existing `@@unique([orderId, invoiceType])` and
    lets a multi-supplier order carry several shipping invoices.
  - Add `@@unique([subOrderId, invoiceType])` for idempotency. MySQL treats NULL
    `subOrderId` rows as distinct, so CLIENT invoices are unaffected.
  - VAT: VAT-inclusive like all invoices (back 14% out of the fee; never add on top).

### Backend flow

**Order creation (`orders.service.ts`)**
- Stop calculating shipping.
- Set `shippingCost: 0` and drop shipping from `total`, `adminMargin` and
  `resolvePaymentHold`.
- `destinationSectionId` stays required, since it is needed to price shipping later.
- Remove the estimate endpoint `POST /orders/shipping-cost` and the client's
  `estimateOrderShippingCost`. Checkout was its only consumer.
- `ShippingCostService` and `POST /shipping/...` stay.

**Assignment (`sub-orders.service.ts` ~1894-1975)**
- Stop recalculating sub-order shipping at assignment.
- `repriceOrderFromSubOrders` no longer moves shipping into the order total.

**Ship step (`updateStatus` → SHIPPED)**
- `shippingClass` becomes required.
- Compute the fee with `calculateClassShippingCost({destinationSectionId,
  sourceSectionId, items}, shippingClass)`.
- Persist `shippingClass`, `deliveryFee` and `deliveryFeeSetAt`. `shippingCost` stays 0.
- In the same transaction, upsert the SHIPPING invoice as ISSUED.
- Notify the customer:
  «تم تحديد مصاريف شحن طلبك #… بـ X ج.م، تُدفع للمندوب عند الاستلام». This goes
  through the existing notification service, so WhatsApp follows if it is wired for
  that type.
- Delete `capSupplierShippingInTx` and `escalateCappedShippingClass`.

**Editing the fee**
- The supplier may change the size while the sub-order is SHIPPED and not yet
  DELIVERED. A new endpoint, or the same DTO on a "re-pick size" action, recomputes the
  fee and updates the ISSUED invoice in place.
- An admin may override `deliveryFee` with a free amount for disputes (admin order
  page), which updates the invoice too.
- Once DELIVERED, the fee is locked.

**Delivery (sub-order DELIVERED)**
- The SHIPPING invoice for that sub-order becomes PAID (`paidAt = now`).

**Supplier collection (`supplier-view.util.ts`)**
- `amountToCollectFromCustomer` = current product amount + `deliveryFee`. The fee is
  always collected, even when the order is fully prepaid.
- Expose `deliveryFee` separately so UIs can show the breakdown.
- `amountOwedToSupplier` and `depositHeldByPlatform` are unchanged.
- The same breakdown applies in `project-orders.service.ts`, cabin-manufacturer view
  and delivery notes where they render "المطلوب تحصيله".

**Platform money**
- Commission, platform dues, trader ledger and admin margin never read `deliveryFee`.
  Add tests that pin this.

### Invoice-paid bug (bundled)

`releasePaidOrder` calls `createInvoiceForOrder`, which returns the checkout-time ISSUED
invoice untouched. Fix: call `invoiceService.updateInvoiceStatusByOrder(orderId)` right
after it, so a confirmed FULL transfer flips the CLIENT invoice to PAID with `paidAt`.
DEPOSIT orders stay ISSUED until delivery, as today.

### Frontends

**frontend-client checkout**
- No estimate call.
- Shipping row: «الشحن: يُحدَّد لاحقًا ويُدفع عند الاستلام».
- Note under the total: «الإجمالي للمنتجات فقط. سعر الشحن هيوصلك في إشعار قبل
  التسليم وله فاتورة منفصلة تدفعها للمندوب.»
- Transfer amounts are computed on products only. Applies to EN translations too.
- The deposit toggle is untouched; it already exists in Admin → Settings → deposits.

**frontend-client order page**
- Per shipment: «الشحن: في انتظار التسعير» or «الشحن: X ج.م – يُدفع عند الاستلام»
  plus a «فاتورة الشحن» button.
- The invoice page and PDF render the SHIPPING type titled «فاتورة شحن – طلب #…»,
  with one line «مصاريف الشحن» and no supplier identity.
- Customer invoice access must allow SHIPPING invoices owned by the user. Verify the
  existing ownership check works with `orderId = null`.

**frontend-trader order page**
- The size picker becomes required on «تم الشحن».
- Show the computed price before confirming. Add a preview call: a GET quote for a
  class on this sub-order, reusing `calculateClassShippingCost`.
- The "collect from customer" card shows «متبقي المنتجات + الشحن = الإجمالي».

**frontend-admin order page**
- Per shipment: size, fee, shipping invoice status.
- Override-fee action.

### Removed

- Checkout shipping estimate and its API route.
- Assignment-time shipping repricing.
- The shipping cap and the escalation notification.
- Shipping inside `Order.total` / `SubOrder.shippingCost` for new orders.

## Testing

- **e2e — full lifecycle:**
  - Place an order: total = products, `shippingCost` 0, transfer amount excludes
    shipping.
  - Supplier ships with a size: `deliveryFee` matches `calculateClassShippingCost`, and
    the SHIPPING invoice is ISSUED and owned by the customer.
  - Customer can fetch the invoice; another customer cannot.
  - Deliver: the SHIPPING invoice is PAID.
- **e2e — required size:** SHIPPED without `shippingClass` → 400.
- **e2e — multi-supplier:** one shipping invoice per sub-order.
- **e2e — fully prepaid:** `amountToCollectFromCustomer` equals `deliveryFee`.
- **e2e — FULL transfer confirmed:** the CLIENT invoice is PAID with `paidAt` (the bug).
- **Unit:** `computeSupplierView` with fee; commission/dues ignore the fee; the
  re-pick/override updates the invoice; locked after delivery.
- Update or remove existing tests for the cap/escalation and the checkout estimate.
- `tsc` clean in backend and all three frontends.

## Out of scope

- Any platform cut on shipping.
- Online payment of shipping.
- Migrating existing orders.
