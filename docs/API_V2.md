# API v2 additions (for the v2 design screens)

Everything here is **additive and backwards compatible**: new optional request fields, new
response fields, new endpoints. Old apps keep working unchanged. Base path `/api/v1`, auth as
everywhere else (Bearer token or the app's session cookie). Dates are ISO strings; money is a
number in the request country's currency (never converted).

Branch `v2/backend`. Migration `20261206100000_v2_offer_pro_and_trader_hours` (two columns, defaults).

| # | What | Where |
|---|---|---|
| 1 | «سعر PRO» per offer | `PUT /trader/market/requests/:id/offer`, `GET /trader/market/requests/:id`, `GET /market/requests/:id` |
| 2 | Distance «3 كم» on offers | `GET /market/requests/:id` |
| 3 | Request title optional with photo/voice | `POST /market/requests` |
| 4 | Trader opening hours; deal-ask delay | `PATCH /traders/me`, `POST /market/offers/:offerId/contact`, `GET /market/requests/:id` |
| 5 | Role home summaries | `GET /home/technician`, `GET /home/company`, `GET /business/home` |
| 6 | Limits / health (ops) | reveal 429, readiness — see `docs/OPERATIONS.md` |
| 7 | Contact on already-contacted offers; «اشتريت؟» push deep link | `GET /market/requests/:id`, push `data.action` |

---

## 1. «سعر PRO» on an offer

**Definition.** A PRO price is a price the trader marks, on one offer, as a professional price
for a verified technician/company. It is the trader's own flag on the offer (`part_offers.proPrice`),
not computed. It can only be set when the requester is a verified pro (`User.proType` set on
verification approval) at the moment of sending; it does not touch Montra money (the open market is
off-platform, no commission).

### Trader — request detail
`GET /trader/market/requests/:id` adds:

```jsonc
{
  "requester": { "proType": "TECHNICIAN", "companyName": null, "requestsCount": 7 }, // unchanged
  "proPriceAllowed": true,          // show the «سعر PRO» switch on the offer form
  "myOffer": { "...": "...", "proPrice": false }   // when I already offered
}
```

### Trader — send / edit the offer
`PUT /trader/market/requests/:id/offer` body adds:

| field | type | |
|---|---|---|
| `proPrice` | boolean, optional | `true` = «سعر PRO». On an **edit**, omitted keeps the current value (old apps never clear it). |

`proPrice: true` for a requester that is not a verified pro →
**400** `{ "code": "PRO_PRICE_NOT_ALLOWED", "message": "<localized>" }`.

"Verified pro" is one rule everywhere: `proType` set **and** `proVerifiedAt` set. When the
requester is no longer a verified pro, any edit of the offer clears `proPrice` to `false` (even
when the field is omitted), and `proPriceAllowed` is `false` on the request detail.

### Customer — offers list
`GET /market/requests/:id` → every `offers[]` item adds `proPrice: boolean` (badge «سعر PRO»).

## 2. Distance on offers

`GET /market/requests/:id` → every `offers[]` item adds:

| field | type | |
|---|---|---|
| `distanceKm` | integer \| null | Straight line between the **request region** and the **trader's region** centre points (`regions.latitude/longitude`, docs/GEOGRAPHY.md), rounded to whole km. `0` = same region. `null` when the request has no region, the trader has no region, or a region has no coordinates — hide the label. |

`offers[].trader` also carries `regionId` now (additive).

UI copy: `3 كم` / `3 km`. It is an estimate between region centres; do not present it as a road distance.

## 3. Part request title optional with a photo or voice note

`POST /market/requests`: `title` may be omitted when the body has `images` (≥1) or `voiceNoteUrl`
(and no `lines`). The server stores a neutral MSA title:

| attached | stored `title` |
|---|---|
| photos | `طلب قطعة غيار (مرفق صور)` |
| voice note | `طلب قطعة غيار (رسالة صوتية)` |
| both | `طلب قطعة غيار (صور ورسالة صوتية)` |

The title is data (shown as-is in every locale, like a typed title). A `title` that is sent is
still validated (2–200 chars). Without lines, photos, voice note or title the request is still 400.
The customer can rename it later with `PATCH /market/requests/:id` (before the first offer).

## 4. Trader opening hours; deal-ask delay

### Set (trader portal / business app profile)
`PATCH /traders/me` body adds `openingHours` (optional; `null` clears):

```jsonc
{
  "openingHours": {
    "days": [
      { "day": 6, "open": "09:00", "close": "21:00" },   // 0 = Sunday … 6 = Saturday
      { "day": 0, "open": "09:00", "close": "14:00" },
      { "day": 0, "open": "17:00", "close": "22:00" }    // up to 2 ranges per day
    ],
    "note": "الجمعة بموعد مسبق"                          // optional, ≤ 120 chars
  }
}
```

Rules: `HH:MM` 24-hour; `close` may be `"24:00"`; `close <= open` means the range runs past
midnight and belongs to the day it opens (e.g. `18:00–02:00`); same-day ranges must not overlap; a
day with no range is closed; `{ "days": [] }` = no fixed hours (note only). Stored normalized
(sorted). Errors: **400** with `code` one of `OPENING_HOURS_BAD_SHAPE`, `OPENING_HOURS_BAD_DAY`,
`OPENING_HOURS_BAD_TIME`, `OPENING_HOURS_EMPTY_RANGE`, `OPENING_HOURS_TOO_MANY_RANGES`,
`OPENING_HOURS_OVERLAP`, and `message` in the trader's language (ar/en). Overlaps are checked
across midnight too: a range running past midnight (18:00–03:00) must end before the next day's
first range opens (Saturday night wraps to Sunday). `GET /traders/me` returns `openingHours` as stored (or `null`).

### Read (customer, after «تواصل»)
`POST /market/offers/:offerId/contact` → `trader` adds, and the body adds `dealAskDelayMs`:

```jsonc
{
  "trader": {
    "...": "...",
    "address": "مدينة نصر — شارع مكرم عبيد",
    "openingHours": { "days": [ ... ], "note": "..." },          // or null
    "openingStatus": {                                           // null when no hours, or days: [] (note only)
      "openNow": true,
      "closesAt": "21:00",                                       // when open ("00:00" for 24:00)
      "opensAt": null                                            // when closed: { "day": 6, "time": "09:00" }
    }
  },
  "dealAskDelayMs": 86400000,
  "phone": "+20…", "whatsapp": "+20…", "whatsappUrl": "https://wa.me/…"
}
```

`openingStatus` is computed in the trader's **country time zone** (`geo_countries.timezone`) at the
moment of the reveal. Copy: open → «مفتوح حتى 9 م»; closed → «يفتح السبت 9 ص». Format the
`HH:MM` locally (12-hour with ص/م in Arabic).

### Deal-ask delay («بعد … سنسألك: هل اشتريت؟»)
`GET /market/requests/:id` adds:

| field | type | |
|---|---|---|
| `dealAskDelayMs` | number | `DEAL_ASK_DELAY_MS` (currently 24 h). Build the sentence from it; do not hard-code «يومين». |
| `dealAskAt` | date \| null | first contact reveal + delay. `null` before any reveal, and `null` once the deal answer is final (`deal.outcome` BOUGHT / BOUGHT_ELSEWHERE / GAVE_UP; NOT_YET keeps it). The question may come earlier if the request closes/expires first. |

The same `dealAskDelayMs` is in the contact-reveal response above.

### Contact on offers already contacted
`GET /market/requests/:id` → every `offers[]` item adds `contact`:

```jsonc
"contact": {                       // only when contacted === true; otherwise null
  "phone": "+20…", "whatsapp": "+20…", "whatsappUrl": "https://wa.me/…",
  "address": "…", "openingHours": { … } , "openingStatus": { … }   // same shapes as the reveal response
}
```

So the app shows the numbers of a trader it already contacted straight from the request page;
it calls `POST /market/offers/:offerId/contact` only for a **new** reveal. (Re-revealing still
works and never spends the reveal budget, see §6.) The `trader` object of an offer never carries
phone/address fields.

### «اشتريت؟» push deep link
The deal-question notification (sent a while after the first reveal) is pushed with
`data = { "screen": "request", "id": "<requestId>", "action": "deal", "notificationId": "…" }`.
On `action: "deal"` the customer app opens the request with the deal sheet («هل اشتريت؟ من مين؟
بكام تقريبًا؟») already up. Every other push is unchanged (no `action`).

## 5. Role home summaries

One call per home. All read-only, scoped to the caller. `/home/*` has a per-user rate limit of
120/min; `/business/home` has no per-user limit of its own (global per-IP limit only) and its
counts are cached ~15 s per business, so a pull-to-refresh within 15 s shows the same numbers.

### `GET /home/technician` (customer app, role CUSTOMER)

```jsonc
{
  "requests": {
    "openRequests": 3,        // ALL my OPEN, not expired part requests (exact count)
    "waitingForYou": 2,       // of those: ≥1 offer and I have not contacted anyone yet
    "offers": 6,              // visible active offers on them
    "newOffers": 2            // of those, received in the last 24 h  («عرضان جديدان»)
  },
  "waitingForYou": [          // ≤ 5, latest offer first
    {
      "id": "uuid", "reference": "PR-ABC123", "title": "كارت كنترول 8 وقفات",
      "lineCount": 1, "image": "https://…/uploads/…jpg",   // first photo or null
      "expiresAt": "…", "createdAt": "…",
      "offersCount": 4, "newOffersCount": 2,
      "bestPrice": 4150, "currency": "EGP", "latestOfferAt": "…"
    }
  ],
  "nearbyJobs": null          // I have no service-provider profile
  // or:
  // {
  //   "providerId": "uuid", "acceptingJobs": true,
  //   "origin": { "id": "uuid", "nameAr": "القاهرة", "nameEn": "Cairo" },   // or null
  //   "items": [                                                            // ≤ 10, nearest first, unknown last
  //     { "id": "uuid", "reference": "SJ-…", "title": "عطل باب لا يغلق", "urgent": false,
  //       "regionId": "uuid", "city": null, "createdAt": "…", "expiresAt": "…",
  //       "category": { "id": "uuid", "nameAr": "…", "nameEn": "…" },
  //       "distanceKm": 2, "seen": false, "offered": false }
  //   ]
  // }
}
```

`nearbyJobs.items` = open, unexpired, not hidden «اطلب فني» jobs dispatched to my provider
profile that I have not declined. Distance origin: my default address's region, else the single
region my profile covers (not «whole country»), else unknown (`origin: null`, all `distanceKm: null`).
Detail/offer screens use the existing provider job endpoints (`GET /provider/jobs/:id`, `PUT /provider/jobs/:id/offer`).

### `GET /home/company` (customer app, role CUSTOMER)

```jsonc
{
  "kpis": { "openRequests": 3, "waitingForYou": 1, "offers": 7, "newOffers": 2, "openTenders": 1 },
  "projectRequests": [        // my open multi-line requests (lineCount > 1), ≤ 5, newest first
    {
      "id": "uuid", "reference": "PR-…", "title": "برج النخيل", "lineCount": 12,
      "offersCount": 5, "newOffersCount": 1,
      "bestTotal": 182000,    // cheapest offer that prices EVERY line; null until one does
      "bestTotalCurrency": "EGP",
      "bestCoverage": { "pricedLines": 10, "lineCount": 12, "coveragePct": 83 }, // most lines one offer prices; null without offers
      "currency": "EGP",
      "expiresAt": "…",
      "pricedLines": 7,       // lines priced by at least one offer
      "progressPct": 58       // pricedLines / lineCount, rounded
    }
  ],
  "openTender": {             // my OPEN tender closing soonest, or null
    "id": "uuid", "reference": "TN-…", "title": "توريد 3 مصاعد", "status": "OPEN",
    "deadline": "…", "participantsCount": 4, "bidsCount": 2
  },
  "team": null                // no team model for installation companies yet (data gap)
}
```

### `GET /business/home` (business app / trader portal; business guard, action `inbox.read`)

```jsonc
{
  "filters": {                // the inbox chips: open work only (NEW + ACTIVE)
    "all": 12,
    "awaitingPrice": 5,       // «ينتظر سعرك»: part requests I have not priced (inbox status NEW)
    "partRequests": 7,        // part requests NEW + ACTIVE (priced, still open)
    "storeOrders": 4,         // «طلبات المتجر»: store sub-orders NEW + ACTIVE
    "tenders": 1,             // supply tenders joined, still running
    "cabinOrders": null       // null = this business has no such capability (hide the chip)
  },
  "byKind": {                 // full matrix, same buckets as GET /business/inbox?status=&kind=
    "PART_REQUEST": { "NEW": 5, "ACTIVE": 2, "DONE": 10, "CLOSED": 31 },
    "PART_ORDER":   { "NEW": 3, "ACTIVE": 1, "DONE": 40, "CLOSED": 2 },
    "TENDER":       { "NEW": 0, "ACTIVE": 1, "DONE": 0, "CLOSED": 0 }
  }
}
```

Tapping a chip opens `GET /business/inbox` with the matching `kind` and `status`
(`awaitingPrice` → `kind=PART_REQUEST&status=NEW`). Counts follow the inbox exactly, so the chip
and the list always agree.

## 6. Behaviour notes for the apps

- **Contact reveal is rate limited per user**: 60 **new** reveals per hour per bucket
  (`REVEAL_RATE_LIMIT`, `REVEAL_RATE_LIMIT_TTL_MS`). Buckets: market offers; «اطلب فني» offers;
  provider profiles; used market (listings **and** wanted replies share one bucket). Re-opening a
  contact the same user already revealed is free: not counted and never blocked. Over the budget →
  **429** `{ "code": "RATE_LIMITED", "retryAfter": <seconds> }` with a `Retry-After` header.
  Show «حاول مرة أخرى بعد قليل». Before v2 the market and «اطلب فني» reveals counted against their
  surface's 30/minute write budget; provider and used reveals already had 30/hour buckets.
- JSON bodies over `JSON_BODY_LIMIT` (default 100 KB, unchanged) → **413**.
- `GET /api/v1/health/readiness` now also fails (503) when file storage is unusable.

## 7. Managed service bookings paused (owner decision 2026-12-06)

Montra does not install or maintain elevators itself. Installation, maintenance, repair and
modernization are an open market: the customer posts a technician request
(`POST /service-jobs`, «اطلب فني»), verified technicians/companies send offers (each with its own
visit fee and price) and the customer deals with them directly. Montra takes no money.

- `POST /service-requests` (customer, managed booking: inspection fee paid to Montra → visit →
  quote → deposit) now answers **410**:
  ```json
  {
    "statusCode": 410,
    "error": "Gone",
    "code": "MANAGED_SERVICE_PAUSED",
    "message": "<localized, ar/en from the user's locale>",
    "next": { "endpoint": "POST /service-jobs", "screen": "/technicians/request" }
  }
  ```
  Nothing is written. Apps open the technician request with the service pre-selected
  (category slugs `installation`, `maintenance`, `repair`, `modernization`).
- **Existing requests are untouched**: `GET /service-requests`, `GET /service-requests/:id`,
  receipt upload, quote accept/decline, deposit receipt, cancel, maintenance contracts, and every
  `admin/service-requests/*` action (confirm/reject payment, schedule, report, quote, deposit,
  start, complete) keep working.
- Flag: the admin setting `services.managedEnabled` (docs/SETTINGS.md); the env var
  `MANAGED_SERVICES_ENABLED` (passed through both compose files as `${MANAGED_SERVICES_ENABLED:-}`)
  is only the fallback when nothing is stored. `true`/`1`/`yes` (any case) re-enables new bookings; unset,
  empty or anything else = paused. The check applies to customer-created requests only
  (`ServiceRequestsService.create(…, { createdByAdmin: true })` bypasses it; there is no admin
  create route today).
