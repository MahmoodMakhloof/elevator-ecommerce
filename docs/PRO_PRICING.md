# Verified pro pricing (store)

Owner decision (2026-11-30). Verified technicians and companies (`User.proVerifiedAt`,
`User.proType` = `TECHNICIAN` | `COMPANY`) pay less for **store catalog items** because
**Montra waives part of its own commission**. Suppliers are not involved: they set no special
price and are always paid their normal `supplierPrice`. The open market is unchanged (traders
see the verified badge and price freely).

## Money model (unchanged)

- Regular price `R = ceil(max(S + C, S × (1 + m), Smax × (1 + m)))`: `S` is the selected
  supplier's price, `C` the banded commission on `S` (`commission_bands`, or the legacy flat rate + cap),
  `m` is `minimum_margin_rate` and `Smax` is the dearest credible supplier (`pricing-engine.service.ts`).
- Montra's revenue on a line is `price − supplierPrice` (`OrderItem.adminMargin`,
  `SubOrder.adminMargin`). Accrual records that spread as-is (`commissions/platform-dues.ts`,
  single-margin model). It never recomputes the bands. So a lower sale price lowers Montra's
  recorded commission by exactly the discount, and there is no ledger drift.

## Rule (`backend/src/pricing-engine/pro-discount.ts`)

```
pct   = setting for the customer's proType (0–100; 0 when disabled / guest / unverified)
W     = C × pct / 100                       waived commission (floored to a cent)
F     = ceil(S × (1 + max(m, minMarginPct/100)))   minimum Montra margin
P     = min(R, max(ceil(R − W), F))         pro price, whole pounds
```

- The discount (`R − P`) never exceeds `W`, and `P` never exceeds `R`.
- Only the commission is waived. Any uplift from the dearer-supplier floor stays.
- Checkout plans suppliers under `P / (1 + max(m, minMarginPct/100))`, so whichever supplier is
  picked still leaves Montra the minimum margin. Without a supplier under that ceiling,
  checkout refuses the order and charges nothing.
- A loyalty discount, when one applies, comes on top. It is funded from the reduced margin
  and keeps its own margin guard.

## Where it applies

Server-side and authoritative:

- Item detail (`GET /client/items/:id`, `/slug/:slug`) and the cart check
  (`POST /client/items/availability`), for a signed-in verified pro through the optional JWT.
  The pro type is cached for 60 s.
- Catalog lists (`GET /client/items`: browse, search, category, brand, featured, related)
  and favorites, through the same optional JWT. The list resolves the pro context ONCE per
  request (`getProPricingContext`: cached pro type + cached settings), prices every item
  the regular way (the engine already returns the selected supplier price and commission)
  and overlays the pro price on that result (`applyProOverlay` → `overlayProPrice`, same
  math as `computeProPrice`). No extra query per item. `?ids=a,b,…` (≤ 50) re-reads exactly
  those items.
- Checkout (`OrdersService.create`) reads the user row uncached.

Caching: the item endpoints always send `Vary: Authorization, Cookie`, and a signed-in
caller's response is `Cache-Control: private, no-store` (`client-items/catalog-cache.ts`).
The storefront's server-side (ISR) catalogue reads are anonymous, so shared HTML only ever
holds regular prices; for a signed-in verified pro each `ProductCard` re-prices on the
client (`lib/catalog/use-pro-prices.ts`: cards batched into one `?ids=` call, cache keyed
by user id + pro type and dropped when it changes; a guest's view undoes any pro price).
The customer app sends its token on list calls and reloads lists/item screens when the
price scope (pro type) changes.

Cart and checkout (web and app) show the badge per line from the server's availability
check (the prices checkout charges) and a «وفّرت X بسعر الفنيين/الشركات» line in the
totals, separate from the loyalty discount.

Response fields: `finalPrice` (pro price), `regularPrice`, `proDiscountType`. The storefront and
the customer app show «سعر الفنيين» / «سعر الشركات» with the regular price struck through.

## Audit columns (migration `20261201140000_pro_commission_discount`)

- `orders.proPricing`, `orders.proType`, `orders.proDiscount` (Σ (R − P) × qty).
- `order_items.regularPrice`, `order_items.proDiscountPct`, `order_items.commissionBefore`
  (`R − supplier`, per unit). The margin after the discount is the existing `adminMargin`.

## Admin settings (Settings → «أسعار الفنيين والشركات», `SystemSetting`)

| key | type | default |
|---|---|---|
| `pro.discountEnabled` | 0 / 1 | 0 |
| `pro.technicianCommissionWaiverPct` | 0–100 | 0 |
| `pro.companyCommissionWaiverPct` | 0–100 | 0 |
| `pro.minMarginPct` | 0–100 (% of supplier price; the stricter of this and `minimum_margin_rate` applies) | 0 |

The values are validated on save (`settings-registry.ts`). The pricing engine caches them
for 30 s, together with the commission settings.

## Pro discount + loyalty points together

A verified pro keeps **both** discounts: the pro price on each item and the
loyalty-points discount on the order (for example 1% + 1%). Two admin limits
apply to the combination (settings tab «أسعار الفنيين والشركات»):

| Setting | Meaning |
|---|---|
| `pro.maxCombinedDiscountPct` | Pro + loyalty together never exceed this % of the regular items total. 0 = no extra cap. |
| `pro.minMarginPct` | Montra keeps at least this % of the supplier cost after **both** discounts. |

Only the loyalty part is reduced when a limit is hit (the pro price is already
shown per item). The loyalty service's own guards (margin guard, monthly cap)
still apply first. Logic: `capLoyaltyForPro` in
`backend/src/pricing-engine/pro-discount.ts`, applied in `OrdersService.create`.
