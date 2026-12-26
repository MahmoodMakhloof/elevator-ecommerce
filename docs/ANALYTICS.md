# Usage tracking & «المؤشرات» (north-star)

Year-1 goal: collect data from day one. This is Montra's own first-party usage
tracking (no third party). It is separate from the storefront's optional
GA4/GTM/Clarity tags (`frontend-client/lib/analytics/config.ts`, SEO work) and from
`activity_logs` (the admin audit trail).

## Google Analytics (the website)

Events are named in one place, `frontend-client/lib/analytics/config.ts`. The ones to judge a page or a channel by:

| Event | When |
| --- | --- |
| `generate_lead` `{lead_type}` | a request the server took: `part`, `parts`, `technician`, `service`, `cabin`, `project`, `tender`, `contact` (a provider's or a used listing's number), `partner` |
| `whatsapp_click`, `phone_click` | any WhatsApp or phone link, from every page |
| `request_start` `{item_id}` → `request_signin` → `generate_lead` | the way from a product to a sent request: where people leave it |
| `view_item`, `add_to_cart`, `order_created`, `purchase` | the store, with Google's own names |

`trackLead(type)` (`lib/analytics/track.ts`) is called by the API functions themselves, so a new form that uses them is counted. To
see them as conversions, mark `generate_lead`, `whatsapp_click` and `phone_click` as key events in Google Analytics (Admin → Events).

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

**Counting start.** Trial visits before launch are kept but not added up: the page counts from
`analytics.countFrom` (a row of `system_settings`; first set on 2026-12-24 by the migration
`20261224160000_metrics_count_from`). «ابدأ العدّ من الآن» (`POST /api/v1/admin/metrics/restart`) moves it to this
moment; «اعرض الأرقام السابقة أيضًا» (`?all=1`) shows everything recorded. Nothing is deleted by either.

**Crawlers are not visitors.** Batches from search and SEO crawlers, link previews, speed and uptime checks and test
browsers are answered 202 and not stored (`backend/src/analytics/bots.ts`). Until 2026-12-24 they were counted, which
is most of the difference between «مستخدمون نشطون» of the site and Google Analytics before that day.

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
- Deleted accounts: see below.

## Deleted accounts

Admin **منطقة الخطر** (`/dashboard/danger-zone`, superadmin). «حذف نهائي» of a user, trader or order also removes what
names them without a foreign key, so no number still counts them:

- **usage events**: those of the user, those about their requests / jobs / tenders / listings / orders (an offer or a
  payment is recorded without a user), and the guest events of a device that only deleted accounts used;
- **rows**: tenders and bids, confirmed deals, used listings and ads, contracts, referrals, reports, subscriptions,
  charges, WhatsApp chats, sign-in codes… One list, `backend/src/superadmin/footprint/refs.ts`, says for each column
  whether the row goes with the account, stays and stops naming it, or is left as it is. `refs.spec.ts` fails when a new
  table names an account and is in none of the three;
- notices that only open what is gone, and private files (identity papers, voice notes, tender and request attachments);
- the ratings and counters of the accounts that stay are worked out again.

Deletes made before 2026-12-24 left those rows behind. The card **«بقايا الحسابات المحذوفة»** on the same page counts
them (`GET /superadmin/purge/leftovers`) and removes them after a confirmation (`POST …/leftovers/clean`), with a JSON
archive in «سجل العمليات» like any other permanent delete. It only takes rows whose account no longer exists.

«إخفاء الهوية» (and deleting your own account in the app) keeps the records on purpose, so they still count.

Not covered: `activity_logs` (the audit trail), QR scan totals, and Google Analytics, which keeps its own data.

## Delivery

- Server: buffered, one `createMany` every 2 s (or 100 events); a DB failure drops the batch with a warning,
  never fails the request.
- Web: batches ≤ 20 every 10 s and on tab hide (`fetch` keepalive, credentials included).
- Mobile: batches ≤ 20 every 15 s and on background; offline batches persist in SecureStore (≤ 40 events) and retry.

## Growth: where requests and sign-ups come from (QR, UTM, Meta)

Growth item 5. Every request and every new account can carry its **source**, stored in
`part_request_attributions` / `user_attributions` (additive tables; `PartRequestSource` is untouched).

**What is stored** (`backend/src/growth/attribution.ts`): channel (`QR` > `REFERRAL` > `ADS` > `SEO` >
`WHATSAPP` > `OTHER` > `DIRECT`), `utm_source/medium/campaign/content/term`, QR code, referral code
(field only; the «هات زميلك» program fills it), landing path, `fbclid`, `gclid`, and the shop trader when
the QR is a shop sticker. UTM values that look like a phone number or e-mail are dropped (no PII).
First touch wins; one row per request/account, never overwritten. A first touch older than
**`growth.attributionWindowDays`** (default 30) is ignored.

**Capture**
- Website: `AttributionCapture` (root layout) keeps the first landing's UTM / `fbclid` / `gclid` / `?ref=` / `?qr=`
  in localStorage (a search-engine referrer with nothing else = organic). `apiClient.createPartRequest` and the OTP
  sign-up send it. A QR scan replaces a weaker earlier touch.
- Customer app: `@montra/core` `captureAppAttribution` reads the deep link that opened the app (same params);
  `marketApi.createRequest` and `authApi.verifyOtp` send it.
- WhatsApp: a `wa.me` link may pre-fill a tag in the first message: `#QR-<code>`, `#REF-<code>`, `#C-<campaign>`.
  When the customer posts a request in the chat, the tag (else plain `WHATSAPP`) becomes its source.

**QR stickers**: admin **ملصقات QR** (`/dashboard/growth-qr`; `GET/POST/PATCH /admin/growth/qr`, ADMIN).
Two kinds: *shop* (requests count for that trader, shown as `shopRequests`/`shopScans` in
`GET /trader/market/stats`) and *general* with a campaign code. A sticker encodes
`<FRONTEND_CLIENT_URL>/q/<code>` (never hard-coded). `/q/<code>` records the scan
(`GET /public/growth/qr/:code`, throttled; disabled/unknown codes are not counted) and lands on
`/l/request`. Download SVG/PNG, or print (browser «Save as PDF»). Lists scans, requests and sign-ups per code.

**Meta ads landing `/l/request`**: one screen (photo / text / voice note, country, WhatsApp code, WhatsApp button),
`noindex`. On send, the browser fires Pixel `Lead` and the server fires Conversions API `Lead` with the
**same `event_id`** (deduplication). The server hashes the phone and e-mail (SHA-256, normalised), sends the
client IP/UA and the `_fbp`/`_fbc` cookies, never logs the token and fails silently.

**Configuration** (secrets only in GitHub secrets / the server environment, never in git):

| Where | Name | Notes |
| --- | --- | --- |
| frontend-client build | `NEXT_PUBLIC_META_PIXEL_ID` | public id; the Pixel loads only in production builds (`ANALYTICS_ENABLED`) |
| backend env | `META_PIXEL_ID` | same id |
| backend env | `META_CAPI_TOKEN` | **secret** (Events Manager → Settings → Conversions API) |
| backend env | `META_CAPI_TEST_EVENT_CODE` | optional; Events Manager «Test events» only, remove in production |
| backend env | `META_GRAPH_VERSION` | optional, default `v21.0` |
| admin settings | `growth.attributionWindowDays`, `growth.metaCapiEnabled` | window (days) and the CAPI switch |

There is no cookie-consent banner on the website; `ANALYTICS_ENABLED` is the only gate (as for GA4/Clarity).

## Growth dashboard (admin → «مؤشرات النمو»)

Page `frontend-admin/app/dashboard/growth`, API `GET /admin/growth/kpis` (`/export` for the same numbers as .xlsx), ADMIN only.
Code: `backend/src/growth/growth-kpis.ts` (pure math, unit-tested), `growth-kpis.service.ts` (queries), `growth-export.ts` (workbook).

**Filters:** period (UTC days, default 30), country, governorate (`PartRequest.regionId`), category (its sub-categories are included).
Sign-ups have no region/category, so they follow the country filter only. Hidden and cancelled requests and hidden offers are never counted.

**Headline:** share of requests that received `growth.targetOffers` offers within `growth.targetMinutes` of being posted (defaults 2 and 120).
A request is *settled* once it reached the target or is older than the window; fresh requests that are still inside the window are shown as
«pending» and left out of the percentage, so a busy day cannot make the number look worse than it is.

**Other numbers:** median and P90 minutes to the first offer; requests with no offer (among requests older than the window); weekly trend
(weeks start Monday 00:00 UTC, empty weeks shown as 0); customers whose next request came within 30 / 60 days of their first (only customers old enough to be judged);
traders who answered, overall response rate on dispatches, and the slowest `growth.slowestTopN` traders among those who answered at least `growth.slowestMinAnswered`.

**Sources:** the attribution channel recorded with each request (QR, REFERRAL, ADS, SEO, WHATSAPP, DIRECT, OTHER; unattributed WhatsApp-created
requests count as WHATSAPP, anything else as DIRECT).

**Cost per request:** admins type campaign spend (`growth_campaign_spend`: channel, optional campaign, country, amount, period; the currency comes from the country).
An entry is prorated by the days it overlaps the selected period, then divided by the requests of the same country/channel (and campaign when given).
Currencies are never mixed. It is switched off under a governorate or category filter, because spend is not split that way.

**Limits:** at most 20 000 requests are read per query; the page warns when that cap is hit. No online payment or ad-platform integration: spend is entered by hand.

**Concierge KPIs (concierge item 5)** — same page, same filters plus **channel** (the attribution channel, with the same fallback rule as *Sources*):
- *First valid offer within `growth.firstOfferMinutes`* (default 60): valid = not hidden by moderation and not withdrawn; same «settled / pending» rule as the headline.
  The headline above already covers «2 offers within 2 hours» (`growth.targetOffers` / `growth.targetMinutes`).
- *Funnel* contact → request → first valid offer → confirmed deal, per channel and per governorate. It is a cohort of the requests posted in the period (a deal counts for the day its request was posted).
  «Contact» = new WhatsApp chats (not traders) in the period, shown on the WHATSAPP row; other channels start at the request. Chats have no country/region/category, so contacts are hidden under those filters.
- *Confirmed deals* = `market_deals` BOUGHT on the open market: count, total and average value **per currency** (never added across currencies; Montra deals use the sell price), and Montra's margin from concierge deals (`marginAmount`, admin-only).
- *Trader replies by link vs app*: a reply (non-hidden TRADER offer) counts as «link» when its dispatch has an `OFFER` row in `trader_link_uses`, otherwise «app»; share of link replies and average minutes from dispatch to reply for each.
- Returning customers = the existing «came back within 30 / 60 days» cards. The Excel export gets two more sheets: «القمع» and «الصفقات والردود».

**Deal signals (Stage 2, audit B-4)** — card «جودة تأكيد الصفقات»: `GET /admin/monetization/deal-signals?days=&countryCode=` splits confirmed deals into customer-reported, corroborated by the trader, inferred (trader only), disputed and Montra-fulfilled, with a lower and an upper bound. See docs/MONEY.md §5.

**Readiness gates** reuse this page's numbers (median first-offer time, response rate) plus a traders-with-a-deal share and the ops inbox: docs/MONEY.md §4.

Search Console (which pages bring customers, which queries lack a good page): `docs/SEO_SEARCH_CONSOLE.md`.

Settings (domain *markets*): `growth.targetOffers`, `growth.targetMinutes`, `growth.firstOfferMinutes`, `growth.slowestTopN`, `growth.slowestMinAnswered`.
