# Usage tracking & «المؤشرات» (north-star)

Year-1 goal: collect data from day one. This is Montra's own first-party usage
tracking (no third party). It is separate from the storefront's optional
GA4/GTM/Clarity tags (`frontend-client/lib/analytics/config.ts`, SEO work) and from
`activity_logs` (the admin audit trail).

## North-star: confirmed deals per week

**Confirmed deals per week** is the number of answers «اشتريت» (`BOUGHT`, open market + used market,
`market_deals`) plus «اتفقت» (`HIRED`, services, `service_deals`) given in that week.
Weeks start on **Saturday** (UTC). Because the north-star reads the deal tables, it covers
history from before tracking began and is not affected by event retention. One answer per
request / listing contact / job, so an edited answer never counts twice.

Admin: **لوحة التحكم ← المؤشرات** (`/dashboard/metrics`), API `GET /api/v1/admin/metrics?from=&to=&countryCode=`
(ADMIN). It shows:

- north-star: last full week, this week so far, weekly average, weekly stacked bars by market (+ a table);
- funnel per market, from server events in the range (activity in the window, not a cohort):
  - open market: request posted → requests with ≥1 offer → requests with a contact reveal → «اشتريت» (distinct requests)
  - services: job posted → jobs with ≥1 offer → jobs with a reveal → «اتفقت»
  - used market: listing posted → listings viewed → listings with a reveal → «اشتريت»
  - tenders: published → tenders with ≥1 bid → awarded
  - «محتاج إيه؟»: opened → answered Q1 → routed (then per destination: parts / technician / tender)
  - store: product views → add to cart → order placed → order paid
- active users per surface (distinct signed-in users or anonymous installs/browsers that sent ≥1 event).

`GET /api/v1/admin/metrics/catalogue` returns the catalogue and funnel definitions.

## Pieces

| Piece | Where |
| --- | --- |
| Table `analytics_events` (`AnalyticsEvent`, enum `AnalyticsSurface`) | `backend/prisma/schema.prisma`, migration `20261203200000_analytics_events` |
| **Central event catalogue** (names, sources, allowed props, validation) | `backend/src/analytics/event-catalogue.ts` |
| Ingestion `POST /api/v1/analytics/events` (auth optional, 60 req/min per IP) | `backend/src/analytics/analytics.controller.ts`, `analytics.service.ts` |
| Server helper `track(name, { userId, countryCode, props })` | `backend/src/analytics/track.ts` |
| Dashboard maths (weeks, funnels, conversions) | `backend/src/analytics/analytics-metrics.ts`, `analytics-dashboard.service.ts` |
| Web SDK (one copy per Next app) | `frontend-{client,trader,admin}/lib/analytics/usage.tsx` (`<UsageTracker />` in the root layout, `trackUsage`) |
| Mobile SDK | `mobile/packages/core/src/analytics.ts` (`configureUsage`, `useUsageTracking`, `trackUsage`) |
| Settings (tab «تتبّع الاستخدام») | `analytics.enabled` (default 1), `analytics.retentionDays` (default 395, 30–1825) |

## Ingestion contract

```
POST /api/v1/analytics/events            (202)
{ "surface": "CUSTOMER_APP" | "BUSINESS_APP" | "WEB_CLIENT" | "WEB_TRADER" | "WEB_ADMIN",
  "anonymousId": "a1b2c3d4e5f6…",        // optional, random per install/browser
  "countryCode": "EG",                   // optional
  "events": [ { "name": "screen_view", "occurredAt": "2026-12-03T10:00:00Z", "props": { "screen": "/request/:id" } } ] }   // ≤ 50
→ { "accepted": 1, "rejected": 0, "reasons": {} }      // or { accepted: 0, rejected: 0, disabled: true }
```

- `userId` is taken only from the session (cookie / Bearer); a body cannot set it.
- Unknown names are rejected (`UNKNOWN_EVENT`); clients may send only `client` events (`SOURCE_NOT_ALLOWED`),
  so the deal and funnel events behind the north-star cannot be forged from a browser.
- Undeclared or malformed props are dropped; serialized props > 1 KB reject the event; timestamps older
  than 7 days are rejected, future ones clamped to now.

## Event catalogue

Client (apps + web): `app_opened {coldStart}`, `screen_view {screen}`, `search_performed {area, results}`,
`signin_started`, `market.request_form_opened`, `market.offer_viewed {requestId, offerId}`,
`market.request_viewed {requestId}` (trader), `store.product_viewed {itemId}`, `store.cart_added {itemId, quantity}`,
`store.checkout_started {itemCount}`, `services.job_form_opened`, `services.provider_viewed {providerId}`,
`tenders.form_opened`, `tenders.viewed {tenderId}`, `used.listing_viewed {listingId}`, `used.listing_form_opened`,
`store.used_alternative_clicked {itemId, listingId}`, `used.new_equivalent_clicked {listingId, itemId}`,
`deal.prompt_shown {market}`, `needs.opened`, `needs.answered {step, answer}`, `needs.routed {destination}`.

Server (emitted by domain code after the write succeeds):

| Event | Emitted in |
| --- | --- |
| `auth.signed_up {role, method}` | `auth/phone-auth.service.ts` (new phone account), `auth/auth.service.ts` (register, trader, factory) |
| `market.request_posted {requestId, lineCount, hasPhotos, hasVoice, source, repost}` | `open-market/open-market.service.ts` createRequest |
| `market.offer_sent {requestId, offerId, optionCount}` | same, submitOffer (new or re-activated offer) |
| `market.contact_revealed {requestId, offerId}` | same, revealContact (first reveal) |
| `deal.answered {market, outcome, hasAmount, refId}` | `open-market/market-deals.service.ts` (OPEN, USED), `service-jobs/service-deals.service.ts` (SERVICES) |
| `store.order_placed {orderId, itemCount, paymentMethod}` / `store.order_paid {orderId}` | `orders/orders.service.ts` (checkout, wallet-paid, releasePaidOrder), `sub-orders/sub-orders.service.ts` (COD balance) |
| `services.job_posted`, `services.offer_sent`, `services.contact_revealed`, `services.provider_hired` | `service-jobs/service-jobs.service.ts`, `providers/providers.service.ts`, `service-deals.service.ts` |
| `tenders.published`, `tenders.bid_submitted` (first bid), `tenders.awarded` | `tenders/tenders.service.ts` |
| `used.listing_posted`, `used.contact_revealed`, `used.listing_sold` | `used-market/used-market.service.ts` |
| `provider.verified {kind}` | `verification/verification.service.ts` (technician/company), `traders/traders.service.ts` (trader) |

The SDKs also derive funnel steps from routes (`ROUTE_EVENTS` in each SDK), so screens need no extra calls.

### Adding an event

1. Add it to `EVENT_CATALOGUE` (label, sources, props with types).
2. Client event: add the name to `UsageEventName` in the four SDK copies (a backend spec fails otherwise).
3. Server event: `track('x.y', {...})` right after the domain write — never inside a transaction that may roll back.

## Privacy rules

- **Never** phone numbers, e-mails, names, addresses, message or search text, or money amounts.
  Prop types enforce it: ids must be UUIDs or references starting with a letter (no 7+ digit runs),
  numbers are bounded integers, strings are closed enums or route patterns (ids → `:id`, query/hash dropped,
  non-ASCII refused).
- Identity: the signed-in user id (from the session) or a random anonymous id; no device fingerprint, no IP stored.
- Opt-out: web honours Do-Not-Track / Global Privacy Control and `setUsageOptOut(true)`; mobile
  `setUsageOptOut(true)`; `NEXT_PUBLIC_USAGE_TRACKING=0` / `EXPO_PUBLIC_USAGE_TRACKING=0` per build;
  `analytics.enabled = 0` stops all recording server-side. There is no in-app consent toggle yet.
- Retention: events older than `analytics.retentionDays` are deleted every 6 h (distributed lock).

## Delivery

- Server: buffered, one `createMany` every 2 s (or 100 events); a DB failure drops the batch with a warning,
  never fails the request.
- Web: batches ≤ 20 every 10 s and on tab hide (`fetch` keepalive, credentials included).
- Mobile: batches ≤ 20 every 15 s and on background; offline batches persist in SecureStore (≤ 40 events) and retry.
