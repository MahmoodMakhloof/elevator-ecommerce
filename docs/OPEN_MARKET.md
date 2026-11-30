# السوق المفتوح (Open market)

The customer posts a part request (photos, a voice note, a few specs). Every trader
interested in its category is notified. Traders answer with offers (one or more
prices). The customer compares the offers and taps **contact** to get the trader's
number. Montra stays out of the deal: the contact reveal is the only record of who
won it, and it triggers the "rate the trader" request.

Built to run in any Arab country, in Arabic and English, and in more languages later.

Backend: `backend/src/open-market/`, `geo/`, `i18n/`, `verification/` · Migrations: `20261129120000_open_market`, `20261201100000_market_core_integrity`, `20261201190000_market_quote_lines`.

## Flow

| Step | What happens |
|---|---|
| Customer signs in | `POST /auth/otp/request` → WhatsApp code → `POST /auth/otp/verify` (`client: "app"` returns the token in the body). An account is created on first sign-in. |
| Customer posts | `POST /market/requests` with `countryCode` (+ `regionId`, `city`): **where the part is delivered, chosen by the customer**, never taken from their phone. Dispatch rows are created (one `createMany`, `notifyPending = true`) for every active, non-muted trader in the category (or its parent) **in that country or exporting to it**, and the call returns. `OpenMarketDispatcher` (every 15 s, and kicked right after the post) sends the in-app notices and Expo pushes and stamps `pushSentAt` / `notifiedAt`. **No category:** at most `MARKET_UNCATEGORIZED_FANOUT` (25) traders, verified first, then best rated. |
| Trader not reached | No app: WhatsApp template right away. App but not opened within 20 min: WhatsApp template. |
| Trader opens it | `GET /trader/market/requests/:id` marks it seen. If they neither offer nor decline within 3 h, they get one push reminder. |
| Trader offers | `PUT /trader/market/requests/:id/offer` with `options: [{label, price}]`, plus agent / origin / warranty / delivery. Valid 24 h by default (7 days max). The customer gets a push right away. Customers without the app get a WhatsApp message at most every 30 min. |
| Customer contacts | `POST /market/offers/:id/contact` returns the phone, WhatsApp and a wa.me link, the offer text unmasked, and records the reveal. |
| Trader changes prices | The previous prices go to `PartOffer.priceHistory` (last 10) and `priceUpdatedAt` is set. If the offer was already active (the customer saw it), the customer gets a push + in-app notice «عدّل التاجر سعر عرضه … بدلًا من …» (at most every 10 min per offer). The offer card shows «السعر محدَّث · كان X». |
| Rating | 3 days after a reveal: push, or a WhatsApp template if push did not reach. `POST /market/offers/:id/review`, accepted from 24 h after the reveal (see «Limits and integrity»). |
| Expired without offers | The customer gets an in-app notice + push «انتهت مدة طلبك دون عروض» with a repost action (no WhatsApp: there is no template for it). |
| Admin | `GET /admin/part-requests?noOffers=true`. An admin alert is raised for any request still without offers after 2 h. |

Traders choose their categories with `PUT /trader/market/categories` and the countries
they export to with `PUT /trader/market/countries`. Their own country is
`TraderProfile.countryCode`. **A trader with no categories receives nothing.**

## Quote requests with several items (طلب عرض سعر بعدة بنود)

Rules: `open-market/market-lines.ts`, `market-files.ts` (specs `market-lines.spec.ts`, `market-files.spec.ts`, `open-market.lines-view.spec.ts`).

**Request.** `POST /market/requests` takes `lines: [{ kind: PART|SERVICE, name, quantity?, unit?, brand?, partNumber?, notes?, images? (≤ 3, our uploads), categoryId? }]`
(1–30) next to the general fields. `title` becomes optional with lines (defaults to the first line's name). Stored in
`PartRequest.lines` (JSON, numbered `no` 1..n) with `lineCount`. Matching and backfill use the **union** of the request
category and the line categories (`part_request_categories`, ≤ 10; the request's `categoryId` is the first one); without any
category the `MARKET_UNCATEGORIZED_FANOUT` cap applies as before. Editing (before the first offer) may replace `lines` and
`attachments`; a line category outside the request's current set is dropped (repost to change matching).

**Compatibility — read-time adapter, no backfill.** Rows from before lines (and requests still posted by old app versions
during the rollout) have `lines = NULL` and are read as one PART line built from `title`, `quantity`, `brand`, `categoryId`
(`requestLines()`). Every read (`GET /market/requests/:id`, `GET /trader/market/requests/:id`) returns `lines` in both cases.

**Files.** `POST /market/files` (multipart `file`; customers and traders; xlsx, xls, csv, pdf, docx, doc, jpg, png, webp; type
checked from the bytes against the extension; 10 MB; per uploader 40 files / 150 MB a day → 429 `MARKET_FILES_CAP`; 30 uploads/h)
→ `{ url, name, size, mime }`. Stored privately under `market-files/` (`MarketFile` row). Requests take `attachments: [url]` (≤ 5),
offers `attachments: [url]` (≤ 1); each URL must be a file **the same user** uploaded (400 `FILE_NOT_ALLOWED`).
`GET /market/files/:filename` (signed in) serves it to the uploader, admins, the **request owner and the traders it was dispatched
to** (request files; not while hidden by moderation) and the **request owner** (offer files; not while the offer is hidden); anyone else 404.
Browsers/apps open files with `POST /market/files/:filename/link` → `{ path: "/market/files/dl/<exp>/<sig>/<file>", expiresAt }`
(HMAC with `MARKET_FILE_LINK_SECRET` or `JWT_SECRET`, 5 minutes). Downloads: `Content-Disposition: attachment` (images inline),
`nosniff`, `no-store`, CSP sandbox. **Files cannot be masked**: a phone written inside a sheet or PDF reaches the other side; only the
displayed file name is masked. The upload UIs warn about it. Account deletion clears `attachments`. Mobile apps show and open files;
picking documents there needs `expo-document-picker` (not a dependency), so attaching is on the web.

**Offer.** `PUT /trader/market/requests/:id/offer`:
- `lines: [{ line, unitPrice, alternative?, note? (≤ 300), leadTimeDays? (0–365) }]` for **any subset** of the lines (partial offer),
  plus optional `total`. `subtotal = unitPrice × the line's quantity` (rounded to the currency). `total` defaults to the sum of the priced
  lines; a lower total is a bundle discount; a higher one is refused (400 `TOTAL_ABOVE_SUM`; delivery goes in the note). Errors:
  `UNKNOWN_LINE`, `DUPLICATE_LINE`, `BAD_PRICE`, `BAD_TOTAL`, `NO_PRICES` (localized message + `line`).
- `options` (several prices for the one part) are kept **only for single-line requests**; a multi-line request needs `lines`
  (400 `LINES_REQUIRED`); both at once → 400 `ONE_PRICING_MODE`.
- Stored: `PartOffer.lineItems` (JSON) and `minPrice` = the **total** (sorting, price history, "price updated" notices keep
  working with totals; history entries also keep `lines: [{line, unitPrice}]`). For line offers `options` holds one option with the
  total, so older apps still show a price. A change of any unit price counts as a price change.
- Reads add `total`, `linesSum`, `discount`, `coverage: {priced, of, full}` ("covers N of M lines") and `attachment`.

**Customer.** Offers stay sorted by total (cheapest first); the storefront and the customer app show a coverage badge, the per-line
table (unit × qty, alternative, supply days, items sum, discount, total) and a **compare table** (lines × traders, cheapest unit price
per line highlighted, totals with coverage). Reveal, contact and rating are unchanged; the reveal also returns `lineItems` and
`attachment` unmasked.

**Masking.** Traders always get line `name`, `unit`, `brand`, `partNumber`, `notes` and the customer's file names masked; the customer
gets line `note`s and the offer file name masked until the reveal (`contactMasked` covers them).

**Notices.** Pushes, in-app notices and WhatsApp template parameters name a multi-line request «{title} (عدد البنود: N)» / "{title} (N items)"
(`market-text.ts`); a new line offer is announced as «سعّر التاجر X من N بنود، الإجمالي …».

## Request lifecycle (customer)

| Action | Endpoint | Rule |
|---|---|---|
| Edit details | `PATCH /market/requests/:id` (title, description, images, voiceNoteUrl, brand, specs, quantity, city, lines, attachments) | Open and **no offer ever** (409 `REQUEST_LOCKED` after). Category and country stay: repost to change them. |
| Extend | `POST /market/requests/:id/extend` | **Once** (`extendedAt`). Open: +3 days on top of the current expiry. Expired in the last 7 days: opens again for 3 days. |
| Repost | `POST /market/requests/:id/repost` | Expired, closed or cancelled. Creates a new request (`repostOfId`), same caps as a new post. Only our own media is copied; lines (own photos, active categories) and the customer's own files are copied too. |

`GET /market/requests/:id` returns `canEdit`, `canExtend`, `canRepost` and, per offer, `contactedAt`, `rateableAt`,
`priceUpdatedAt`, `previousMinPrice`, `contactMasked`, `trader.ratingCount`.

## Trader history and stats

`GET /trader/market/requests?tab=` — `new` / `offered` (open), `closed` (no longer open, any outcome), `history`
(every request I offered on). Items carry `status` (`EXPIRED` also for open-past-expiry), `declined`, `backfill`, and
`myOffer.{status, contacted, priceUpdatedAt}`. `GET /trader/market/stats` → `requestsReceived(30d)`, `offersSent(30d)`,
`declined`, `contacted`, `responseRate` (offers ÷ requests received, %), `contactRate` (revealed ÷ offers, %), `rating`, `ratingCount`.

**Backfill:** when a trader changes its categories or export countries (or `OpenMarketService.queueBackfill(traderId)`
is called on sign-up/activation), `TraderProfile.marketBackfillDueAt` is set. The dispatcher sends it the open,
unhidden requests that match (newest first, at most `MARKET_BACKFILL_MAX` = 30; uncategorized requests are not
backfilled) as dispatch rows with `backfill = true`, announced in **one** summary notice. Only the newest one can
trigger a WhatsApp fallback (quiet hours apply as usual).

## Limits and integrity

| What | Rule | Env (default) |
|---|---|---|
| Rate limits | Market endpoints skip the global per-IP throttler (carrier NAT) and use `UserThrottleGuard` (per user id, IP fallback, Redis): 120 reads/min, 30 writes/min, 20 posts/h. | — |
| Requests per day | Rolling 24 h per customer; 429 `MARKET_REQUEST_CAP` with a localized message. | `MARKET_REQUESTS_PER_DAY` (10), `…_PRO` (30, verified technicians/companies) |
| Offers per day | New offers per trader (edits are free); 429 `MARKET_OFFER_CAP`. | `MARKET_OFFERS_PER_DAY` (60), `…_VERIFIED` (200) |
| No category | Fan-out capped instead of refused (non-technical customers often do not know the category; refusing would lose the request). | `MARKET_UNCATEGORIZED_FANOUT` (25) |
| OTP | Per phone and global, rolling 24 h, on top of 5/h per phone; 429 `OTP_PHONE_DAILY_CAP` / `OTP_GLOBAL_DAILY_CAP` (localized). The global cap logs an error. | `OTP_MAX_PER_PHONE_PER_DAY` (10), `OTP_MAX_GLOBAL_PER_DAY` (5000); 0 disables |
| Media | `images` / line `images` / `voiceNoteUrl` must be our uploads: `<STORAGE_PUBLIC_URL or BACKEND_URL>/uploads/<file>` (voice: `uploads/voice/<file>`) or legacy `/uploads/…`; else 400 `MEDIA_NOT_ALLOWED`. | `MARKET_MEDIA_EXTRA_BASES` |
| Rating | Not before 24 h after the reveal (403 `RATING_TOO_SOON` + `retryAt`); never your own trader account or a trader using one of your phones (`RATING_OWN_TRADER` / `RATING_SAME_PHONE`); one per (customer, offer). Accounts younger than 14 days (unless verified pro) are stored with `excludedReason = NEW_ACCOUNT` and not counted. | `MARKET_RATING_MIN_DELAY_HOURS` (24), `MARKET_RATING_MIN_ACCOUNT_DAYS` (14) |
| Trader rating | `refreshTraderRating` = average of public (`isPublic`), non-excluded reviews, **each customer once** (latest); stores `rating` and `ratingCount`. Moderation calls it after hiding a review. | — |
| Contact masking | Phones (Western/Arabic-Indic digits, spaced or hyphenated), WhatsApp/Telegram/tel links and e-mails in the request title/description (for traders, always) and the offer note/origin/labels (for the customer, until reveal) are replaced on read with «[رقم مخفي — استخدم زر التواصل]». Stored as typed; admins see the original. Voice notes are not masked. Rules: `open-market/contact-mask.ts`. Composers show a gentle hint. | — |

Rules live in pure modules with specs: `market-policy.ts`, `contact-mask.ts`, `media-url.ts`, `common/throttle/otp-caps.ts`.

## Countries

The `geo_countries` table (the legacy `countries` table stays behind Sections as `SectionCountry`) is seeded with the 22 Arab countries and the regions of most of them
(`src/geo/countries.data.ts`, SQL generated by `scripts/gen-geo-seed.ts`). **Only Egypt is
enabled.** To launch a country, use `PATCH /admin/geo/countries/SA {"isEnabled": true}`.

- **Phones** are stored as E.164. Sign-in accepts any Arab mobile (checked against that
  country's pattern) and any international number. The phone field takes an optional
  `countryCode` for numbers typed locally.
- **Money:** offers are always in the request country's currency, rounded to its minor
  units. KWD, BHD, OMR, JOD, LYD and TND have 3 decimals; IQD, LBP and others have 0. Columns
  are `DECIMAL(15,3)`.
- **Pre-selection:** `GET /geo/detect` reads the CDN country header (Cloudflare
  `CF-IPCountry`). The app uses the device region. Either way it is only a default.
- **Quiet hours:** WhatsApp messages wait for 08:00–22:00 in the recipient's country.

## Languages

`ar` (default and fallback) and `en`. A user's `locale` is set at sign-up (or from
`Accept-Language`) and changed with `PATCH /auth/me/locale`. Push messages, in-app
notifications and WhatsApp templates follow it. To add a language: add
`src/i18n/messages/<code>.ts`, add one entry in `LOCALES`, and approve the templates in that
language. Countries, regions, categories and items have a `translations` JSON field for
languages beyond Arabic and English.

## Verified technicians and companies

1. The customer uploads photos with `POST /upload/verification-doc` (private, served only to
   them and admins from `/files/verification/…`). They then apply with `POST /verification`
   (`TECHNICIAN` or `COMPANY`). The required documents depend on the country (`geo_countries.proDocs`).
2. The admin reviews the application at `/admin/verifications`, then calls `approve`, `reject`
   (with a reason the customer reads) or later `users/:id/revoke`.
3. Traders see `requester: { proType, companyName, requestsCount }` on every request. They
   never see the customer's name or phone.

## WhatsApp (Meta Cloud API)

WAHA has been removed. Configure it in `backend/.env` (see `.env.example`). The webhook is
`https://api.montralift.com/api/v1/whatsapp/webhook`. Subscribe it to the `messages` field.

Templates to create in WhatsApp Manager, each in **Arabic (`ar`) and English (`en`)**. The names
must match:

| Name | Category | Body | Button |
|---|---|---|---|
| `montra_otp` | Authentication | (Meta's fixed text) | Copy code |
| `montra_part_request` | Utility | ar: `طلب قطعة جديد على مونترا: {{1}} — {{2}}. افتح الطلب وأرسل سعرك.` / en: `New part request on Montra: {{1}} — {{2}}. Open it and send your price.` | URL: `https://trader.montralift.com/market/{{1}}` |
| `montra_offers_received` | Utility | ar: `وصلك {{1}} عرض سعر على طلبك: {{2}}. قارن العروض واختر الأنسب.` / en: `You have {{1}} offers for: {{2}}. Compare them and pick the best.` | URL: `https://montralift.com/market/requests/{{1}}` |
| `montra_rate_trader` | Utility | ar: `هل اشتريت من {{1}}؟ قيّم التاجر وساعد غيرك على الاختيار.` / en: `Did you buy from {{1}}? Rate the trader and help others choose.` | URL: `https://montralift.com/market/rate/{{1}}` |

Free-form messages (bot replies, agent replies) only reach customers within 24 hours
of their last message. Proactive free-text notices outside that window are now
parked as FAILED instead of retried. Order and trader notifications that still use
free text need templates of their own (see "Open items").

## Push

Expo push (`exp.host`), no SDK. The app registers with `POST /devices` after
sign-in and removes the device with `DELETE /devices/:token` on sign-out. Tokens
Expo reports as `DeviceNotRegistered` are deleted.

## Screens

| App | Path | What |
|---|---|---|
| Storefront | `/` (first section), `/market` | Request form: camera/photos, voice note, quick options, delivery country/region. Sign-in (WhatsApp code) only at submit; the draft survives it. |
| Storefront | `/login` | "With mobile" (WhatsApp code) is the default tab, email the second. |
| Storefront | `/market/requests`, `/market/requests/:id` | My requests; offers cheapest total first (live refresh), coverage badges, per-line prices, compare table, files, contact dialog (WhatsApp / call), rating. The request form (`/market`) adds «بنود أخرى» and file attachments. |
| Storefront | `/market/rate/:offerId` | Target of the rating WhatsApp template. |
| Storefront | `/profile/verification` | Apply as a technician or company with document photos. |
| Trader | `/dashboard/market`, `/dashboard/market/:id` | Inbox (new / offered, live refresh; «البنود (N)»), request with the requester badge, its lines and files; offer form with several prices (single-line) or per-line prices + total + optional file (multi-line). |
| Trader | `/dashboard/market/settings` | Categories and export countries. `/market/:id` redirects to the dashboard page (WhatsApp link). |
| Admin | `/dashboard/part-requests` | "Without offers" first («البنود (N)» / «ملفات» tags); the detail page shows the lines table, the customer's files, per offer its line prices (coverage, discount) and file, and who was notified and who saw, offered and was contacted (`GET /admin/part-requests/:id` returns `lines`, `attachments`, offer `lineItems`/`attachment`/totals). |
| Customer app | `request/new` | Request form incl. «بنود أخرى» and file attachments (`AttachFiles`: core `pickDocuments` → `POST /market/files`, ≤ 5, 10 MB, sign-in first). |
| Business app | `trader/request/[id]` | Offer form with an optional file (`OfferFile`, ≤ 1). |
| Admin | `/dashboard/verifications` | Shows the documents (private), approve, reject with a reason, and revoke. |
| Admin | `/dashboard/countries` | Enable or disable a country. |

Voice notes are uploaded with `POST /upload/voice-note` (WebM, Ogg, M4A or MP3, checked from the file
bytes; max 5 MB).

## Open items

- No WhatsApp templates yet for «expired without offers» and «price updated»: in-app + push only. Approve
  `montra_request_expired` / `montra_offer_updated` (utility) to add them.
- Notification types: those notices reuse `PART_OFFER_RECEIVED` with `metadata.kind` (`REQUEST_EXPIRED`, `OFFER_UPDATED`)
  to avoid altering the MySQL enum while other migrations do.

- The existing order and trader WhatsApp notices (`whatsapp-notifier`,
  `whatsapp-order-notifier`, review requests) still send free text. They need templates.
- The admin WhatsApp page still shows a QR/connect card. With the Cloud API, "connect"
  only re-checks the number.
- Store pricing for verified technicians and companies: built, funded by Montra's
  commission only (traders set no special price and are paid their normal price). Rule and
  admin settings: `docs/PRO_PRICING.md`. In the open market nothing changes: traders only
  see the verified badge and price freely.
- The store, checkout, settlements and payments are still Egypt-only:
  `geo_countries.storeEnabled` (EG only) gates checkout server-side (`geo/store-countries.ts`,
  error code `STORE_NOT_AVAILABLE`), and the apps/web hide purchases elsewhere and point to
  the open market.
- UI: the customer, trader and admin screens for the web and the Expo apps.

## Admin operations

Backend: `backend/src/open-market/open-market-admin*.ts`, `market-reports/`, `traders/trader-accounts.service.ts`,
`geo/`, `partner-applications/` · Migration: `20261201110000_admin_market_ops` · Admin pages: below.

### Moderation (`/admin/market/*`, ADMIN)

| Action | Endpoint | Effect |
|---|---|---|
| Hide / show a request | `POST requests/:id/hide {reason}` · `POST requests/:id/unhide` | Traders no longer see it (inbox, detail → 404, no offers). The customer still sees it with `hiddenAt` / `hiddenReason` ("hidden by moderation"). |
| Hide / show an offer | `POST offers/:id/hide {reason}` · `POST offers/:id/unhide` | The customer no longer sees it (nor can reveal it). The trader sees `myOffer.hiddenAt` / `hiddenReason`. |
| Close a request | `POST requests/:id/close {reason?}` | Status `CLOSED`: no more offers. |
| Mute / unmute a trader | `POST traders/:id/mute {reason, until?}` · `POST traders/:id/unmute` · `GET traders/muted` | No new dispatches and no offers (403) while `marketMutedAt` is set and `marketMutedUntil` is null or ahead. |
| Re-dispatch | `POST requests/:id/redispatch` → `{newTraders, reminded}` | Traders who match now get it (dispatcher, `notifyPending`); traders who never opened it get one more push. |
| Invite traders | `GET requests/:id/invite-candidates?search&countryCode&categoryId` · `POST requests/:id/invite {traderIds}` | Hand-picked traders get it whatever their categories/country (`PartRequestDispatch.invitedById`). Muted traders are skipped. |
| KPIs | `GET kpis?from=YYYY-MM-DD&to=YYYY-MM-DD&countryCode=` | Requests per day (by country) and per category, % with ≥1 offer, median time to first offer, reveal rate, ratings (count, average, hidden), trader response rate, top traders, stale requests (open, visible, no offer after 2 h). Default: the last 30 days; max 366. |

The shared rules live in `open-market-admin.filters.ts` (`notMutedTrader`, `VISIBLE_OFFER`,
`assertCanOffer`, `assertRequestVisibleToTrader`) and are used by the customer/trader flows and the dispatcher.

### Reports (disputes)

`POST /market/reports` (signed-in customer or trader, 10/hour, 20/day per account; a repeat of an open report returns it):

```json
{ "targetType": "OFFER | TRADER | REQUEST | CUSTOMER",
  "reason": "SPAM | MISLEADING | ABUSIVE | FRAUD | NO_RESPONSE | PROHIBITED | OTHER",
  "note": "optional, ≤ 1000",
  "offerId": "customer: OFFER, or TRADER", "traderId": "customer: TRADER without offerId",
  "requestId": "trader: REQUEST or CUSTOMER (a request sent to them)" }
```

Customers can only report offers on their own requests; traders only requests dispatched to them (the
customer's identity stays hidden from the trader). Admins work the queue at `GET /admin/market/reports?status&targetType&countryCode`
and `POST /admin/market/reports/:id/resolve {action, note?, muteUntil?, reviewId?}` with `action` =
`DISMISS | NONE | HIDE_CONTENT | MUTE_TRADER | HIDE_REVIEW`. Buttons: storefront request page (per offer),
trader portal request page, customer app offer screen, business app request screen.

### Reviews

`GET /admin/reviews/market?hidden&countryCode&page` lists open-market reviews; `PATCH /admin/reviews/market/:id/visibility {isPublic}`
hides or shows one and calls `OpenMarketService.refreshTraderRating` (hidden reviews do not count).

### Traders and countries

- `POST /traders/admin` creates a trader whose **phone (E.164) is its sign-in** (business app, WhatsApp code); email
  and password are optional. Body: `name, companyName, phone, countryCode, interestCategoryIds[], servedCountries[]`
  (+ profile fields, `partnerApplicationId`). `PATCH /traders/admin/:id` also takes `countryCode`,
  `interestCategoryIds`, `servedCountries`; `GET /traders/admin/:id/market` reads them. Responses carry
  `warnings: COUNTRY_DISABLED | NO_CATEGORIES`. Changes queue a backfill of matching open requests.
- `PATCH /admin/geo/countries/:code` takes `isEnabled, vatRate, weekendDays[] (0 = Sunday), currencyDecimals (0–3),
  sortOrder, proDocs`. Regions: `GET /admin/geo/countries/:code/regions`, `POST …/regions`, `PATCH /admin/geo/regions/:id`
  (`nameAr, nameEn, sortOrder, isActive`), `DELETE /admin/geo/regions/:id` (only unused regions; deactivate others).

### Partner applications (supply growth)

`POST /partner-applications` (public, path unchanged) now accepts any mobile:

```json
{ "kind": "SUPPLIER", "companyName": "…", "contactName": "…",
  "phone": "0512345678 or +966512345678", "countryCode": "SA",
  "regionId": "uuid from GET /geo/countries/SA/regions (optional)", "governorate": "text; required without regionId",
  "categoryIds": ["uuid"], "servedCountries": ["AE"], "phoneProof": "from POST /auth/otp/proof (optional)",
  "email": "", "city": "", "commercialRecord": "", "specialties": "", "message": "" }
```

The phone is stored as E.164 (local numbers read in `countryCode`, default EG). A valid `phoneProof` sets
`phoneVerifiedAt`; an invalid or expired one is refused (400). `GET /partner-applications/status?ref=PA-XXXXXX&phone=…`
(public, 30/hour) returns `{reference, kind, status, countryCode, submittedAt, reviewedAt, phoneVerified,
accountReady, rejectionReason}` (only the «سبب الرفض» line of the admin notes). Admins filter the queue by
country (`?countryCode=`) and `POST /admin/partner-applications/:id/approve` (optional overrides: `countryCode,
interestCategoryIds, servedCountries, email, adminNotes`) creates the trader account (phone sign-in) and links it.

### Admin screens

| Path | What |
|---|---|
| `/dashboard/market-dashboard` | KPIs by date range and country. |
| `/dashboard/market-reports` | Report queue (open / resolved / dismissed) with resolve actions; muted traders tab. |
| `/dashboard/part-requests/:id` | Hide/show, close, re-dispatch, invite traders; hide/show each offer. |
| `/dashboard/reviews` | Tab «السوق المفتوح»: hide/show trader reviews. |
| `/dashboard/traders/new`, `/dashboard/traders/:id` | Country, categories, export countries; mute from the market. |
| `/dashboard/countries/:code` | VAT, weekend, currency decimals, order, verification documents, regions. |
| `/dashboard/partner-applications` | Country filter, categories, «قبول وإنشاء الحساب». |
