# السوق المفتوح (Open market)

The customer posts a part request (photos, a voice note, a few specs). Every trader
interested in its category is notified. Traders answer with offers (one or more
prices). The customer compares the offers and taps **contact** to get the trader's
number. Montra stays out of the deal: the contact reveal is the only record of who
won it, and it triggers the "rate the trader" request.

Built to run in any Arab country, in Arabic and English, and in more languages later.

Backend: `backend/src/open-market/`, `geo/`, `i18n/`, `verification/` · Migrations: `20261129120000_open_market`, `20261201100000_market_core_integrity`, `20261201190000_market_quote_lines`, `20261202100000_market_complete` (see «Market completeness»).

## Flow

| Step | What happens |
|---|---|
| Customer signs in | `POST /auth/otp/request` → WhatsApp code → `POST /auth/otp/verify` (`client: "app"` returns the token in the body). An account is created on first sign-in. |
| Customer posts | `POST /market/requests` with `countryCode` (+ `regionId`, `city`): **where the part is delivered, chosen by the customer**, never taken from their phone. Dispatch rows are created (one `createMany`, `notifyPending = true`) for every active, non-muted trader in the category (or its parent) **in that country or exporting to it**, and the call returns. `OpenMarketDispatcher` (every 15 s, and kicked right after the post) sends the in-app notices and Expo pushes and stamps `pushSentAt` / `notifiedAt`. **No category:** at most `MARKET_UNCATEGORIZED_FANOUT` (25) traders, verified first, then best rated. |
| Trader not reached | No app: WhatsApp template right away. App but not opened within 20 min: WhatsApp template. |
| Trader opens it | `GET /trader/market/requests/:id` marks it seen. If they neither offer nor decline within 3 h, they get one push reminder. |
| Trader offers | `PUT /trader/market/requests/:id/offer` with `lines: [{line, unitPrice, …}]` (a single-part request is one line; the legacy `options: [{label, price}]` are deprecated, see «Legacy price options»), plus agent / origin / warranty / delivery. Valid 24 h by default (7 days max). The customer gets a push right away. Customers without the app get a WhatsApp message at most every 30 min. |
| Customer contacts | `POST /market/offers/:id/contact` returns the phone, WhatsApp and a wa.me link, the offer text unmasked, and records the reveal. |
| Trader changes prices | The previous prices go to `PartOffer.priceHistory` (last 10) and `priceUpdatedAt` is set. If the offer was already active (the customer saw it), the customer gets a push + in-app notice «عدّل التاجر سعر عرضه … بدلًا من …» (at most every 10 min per offer). The offer card shows «السعر محدَّث · كان X». |
| Rating | 3 days after a reveal: push, or a WhatsApp template if push did not reach. `POST /market/offers/:id/review`, accepted from 24 h after the reveal (see «Limits and integrity»). |
| Expired without offers | The customer gets an in-app notice + push «انتهت مدة طلبك دون عروض» with a repost action (no WhatsApp: there is no template for it). |
| Admin | `GET /admin/part-requests?noOffers=true`. The no-response rescue (below) alerts the admins about requests still without offers after `market.rescueHours` awake hours. |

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
table (unit × qty, alternative, supply days, items sum, discount, total) and a **compare table** (price, delivery, warranty,
availability and rating per trader, then lines × traders with the cheapest unit price per line highlighted, totals with coverage).
On a wide screen the storefront opens on this table (one column per trader, cheapest first, «تواصل» at the foot of each) and keeps
the list as the other view; the choice is remembered in the browser. «أقل سعر» goes to the cheapest **full** offer: a partial one gets it only when
no offer covers the whole request. Reveal, contact and rating are unchanged; the reveal also returns `lineItems` and
`attachment` unmasked.

**Masking.** Traders always get line `name`, `unit`, `brand`, `partNumber`, `notes` and the customer's file names masked; the customer
gets line `note`s and the offer file name masked until the reveal (`contactMasked` covers them).

**Notices.** Pushes, in-app notices and WhatsApp template parameters name a multi-line request «{title} (عدد البنود: N)» / "{title} (N items)"
(`market-text.ts`); a new line offer is announced as «سعّر التاجر X من N بنود، الإجمالي …».

## Quote cart (سلة طلب عرض السعر, v11)

Rules: `open-market/market-batch.ts` (spec `market-batch.spec.ts`), service specs `open-market.batch.spec.ts`. Migration `20261207600000_quote_cart_batch`
(additive: `part_requests.batchId` VARCHAR(36), `storeItemId` (no FK), `customerNote` TEXT, both ids indexed).

**Batch.** `POST /market/requests/batch` `{ countryCode, regionId?, city?, voiceNoteUrl?, source?, items: [{ storeItemId?, title?, description?,
customerNote?, images?, quantity (1..999, default 1), condition?: NEW|ANY, categoryId? }] }` (1..20 items) → `{ batchId, reference (of the first),
requests: [{ id, reference, title }], tradersNotified }`. Every item is a normal single-part request (same expiry, place and voice note) sharing
`batchId`, in one INSERT (all or nothing), dispatched to its own category's traders (`OpenMarketDispatcher.enqueueMany`: one insert, one kick).
`condition: ANY` is stored as `acceptUsed` («أقبل قطع مستعملة»). Errors: 400 `STORE_ITEM_NOT_FOUND` (+ `storeItemIds`), `BATCH_ITEM_EMPTY`
(+ `index`), `MEDIA_NOT_ALLOWED`, 429 `MARKET_REQUEST_CAP`. Throttled like a single post (20/h).

**Catalog-linked requests.** With `storeItemId` (batch item or `POST /market/requests`), the title, description snapshot (customer's language,
Arabic first), category (when active) and up to 3 catalog photos come from the store item; client values for those are ignored. The customer's
`images` are appended after the catalog photos (catalog URLs sent back are dropped, the rest follow the private-media rules) and their note goes to
`customerNote`. `PATCH /market/requests/:id` keeps the same lock (title/description ignored, catalog photos kept first) and accepts `customerNote`.
A repost stays catalog-linked while the item is still listed.

**Cap and notices.** The daily request cap counts a batch once. The customer gets ONE in-app confirmation (`market.batchPosted`, link
`/market/requests/batches/:batchId`). A trader matched by several items of a batch gets ONE grouped notice (`market.newBatch`, opens the first
item) and at most one WhatsApp fallback. Items of a batch that expire together without offers get one «انتهت مدة طلبك» notice, and items asked
«هل اشتريت؟» in the same run get one question (link to the batch page, `metadata.requestIds`); answers stay per request.

**Reads.** `GET /market/requests` items and `GET /market/requests/:id` add `batchId`, `batchSize` (1 for a single request), `storeItemId`,
`customerNote`. `GET /market/requests/batches/:batchId` (owner only, else 404) → `{ batchId, reference, createdAt, countryCode, city, region,
country, voiceNoteUrl, batchSize, offersCount, requests: [{ id, reference, title, quantity, condition, images, storeItemId, customerNote, status,
hidden, expiresAt, createdAt, countryCode, city, region, country, batchId, batchSize, offersCount, bestPrice }] }` in cart order.
Trader list and detail add `batchId`, `batchSize` (the whole batch) and `batchSiblings: [{ id, reference, title (masked), quantity }]` (only the
other items THIS trader received, not hidden); the detail also adds `storeItemId`, `catalogItem: { id, name, image } | null` and `customerNote`
(masked). Admin `GET /admin/part-requests/:id` adds `batchSize`, `batchSiblings` (all, with status and offersCount) and `catalogItem`.

**Cart share.** `POST /client/cart-shares` lines accept `mode: BUY|QUOTE` (omitted = BUY). QUOTE lines are stored with their mode and are kept
when the item is active but has no online price (`price: 0`); `GET /client/cart-shares/:token` echoes `mode: 'QUOTE'` on them. BUY lines still need a price.

## Request lifecycle (customer)

| Action | Endpoint | Rule |
|---|---|---|
| Edit details | `PATCH /market/requests/:id` (title, description, images, voiceNoteUrl, brand, specs, quantity, city, lines, attachments) | Open and **no offer ever** (409 `REQUEST_LOCKED` after). Category and country stay: repost to change them. |
| Extend | `POST /market/requests/:id/extend` | **Once** (`extendedAt`). Open: +3 days on top of the current expiry. Expired in the last 7 days: opens again for 3 days. |
| Repost | `POST /market/requests/:id/repost` | Expired, closed or cancelled. Creates a new request (`repostOfId`), same caps as a new post. Only our own media is copied; lines (own photos, active categories) and the customer's own files are copied too. |

| Publish a draft | `POST /market/requests/:id/publish` | Only the owner, only status `DRAFT` (409 `NOT_A_DRAFT`). Drafts come from a linked external system (`docs/INTEGRATION_API.md`): not dispatched, not counted in the daily cap, expire after 14 days, can be edited or cancelled by the owner, cannot be reposted. Publishing checks the cap, sets `OPEN` with a fresh expiry, writes `rfq.published` to the outbox and dispatches to traders. |

`GET /market/requests/:id` returns `canEdit`, `canExtend`, `canRepost`, `canPublish` (drafts) and, per offer, `contactedAt`, `rateableAt`,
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
- **Quiet hours:** WhatsApp messages wait outside the quiet window (admin settings `notifications.quietStartHour`/`quietEndHour`, default 22:00–08:00) in the recipient's country.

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
| Storefront | `/market/requests`, `/market/requests/:id` | My requests; offers cheapest total first (live refresh; table or list on desktop), coverage badges, per-line prices, compare table, files, contact dialog (WhatsApp / call), rating. The request form (`/market`) adds «بنود أخرى» and file attachments. |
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

## Market modes and the managed chat («السوق المُدار»)

One switch per country, `market.mode` (`/dashboard/market-settings` → «وضع السوق», no deploy): `OPEN` (default, the
market as described above: the customer sees the trader and reveals the contact) or `MANAGED` (the trader is not
shown, everything happens in an in-app chat, phone numbers are blocked). The mode is **stamped on the request when it
is created or published** (`PartRequest.mode`), so flipping the switch never changes a request in flight: open
requests keep their mode, only new ones follow the switch (admin sees both counts next to the switch).

**What changes for a MANAGED request**
- Offers reach the customer as an **allow-list view** (`open-market/managed-market.ts` `managedOfferView`, never a deny-list):
  «تاجر #N» (N = the order of the trader's first offer on this request, stable even if a lower-numbered offer is withdrawn),
  «موثّق» as a bare boolean, price, terms, masked note. No company name, logo, rating, phone, WhatsApp, agent flag,
  attachment or trader id, in any customer-facing payload (offers, notifications, chat). Ranking is by price only.
- `POST /market/requests/:id/offers/:offerId/contact` answers **409 `MANAGED_NO_CONTACT`**. The web and apps show «محادثة» instead of «تواصل».
- The trader sees the request as «طلب مُدار» with the customer as «العميل» (no phone) and a chat button.
- OPEN requests are untouched: no chat, same reveal flow (the chat refuses with 409 `CHAT_NOT_MANAGED`).

**Chat** (`backend/src/market-chat/`): one thread per (request, trader), created by the first offer (and by the customer's
«محادثة» button). Tables `market_threads`, `market_messages` (TEXT / IMAGE / SYSTEM, `body` is the masked text, `rawBody`
the original, admin-only), `market_mask_attempts`. Unread counters and read receipts per side.
- **REST** (`/market/chat/*`, JWT, customer or trader): `GET threads`, `GET unread`, `POST offers/:offerId/thread`, `GET threads/:id`,
  `GET|POST threads/:id/messages` (`before` cursor), `POST threads/:id/read`. A stranger gets 404. Admin (read-only):
  `/admin/market-chat/{summary,threads,threads/:id/messages,flags,attempts/:userId}`.
- **Socket** (socket.io, path `/api/v1/market-chat/ws`): auth by JWT in the handshake: `auth.token` (+ `auth.client`) for the apps, or
  the per-app session cookie from an explicitly allowed Origin (never in allow-all CORS mode) for the web. Events in
  `thread:join|leave`, `message:send`, `thread:read` (with `{ok}` / `{ok:false, code}` acks); out `message:new`, `thread:read`,
  `inbox:update`. Rooms per thread (only the two parties join; admins read over REST), a user room for the inbox, at most 8 sockets per user.
  Events are in-process (one API instance); scaling out needs the socket.io Redis adapter. The clients reconnect with backoff and fall back
  to polling the REST history every 6 s, so a blocked WebSocket (nginx `Upgrade` is forwarded since this change) never breaks a chat.
- Offline recipient: push (`data.screen = 'market-chat'`) + an in-app notification (`PART_OFFER_RECEIVED`, `metadata.kind = 'CHAT_MESSAGE'`), at most one per recipient per gap while they have unread messages.
- Photos: the private market photo pipeline (`POST /market/files/photo`, signed links); the uploader's file name is never sent.
- Limits: `market.chat.messagesPerMinute` per user (default 20), 2000 characters, 4 photos.

**Number blocking** (`open-market/contact-mask.ts` strict mode, shared by chat and offers): Arabic-Indic / Persian digits, digits separated by
spaces, dots, dashes or brackets, digits spelled as words (Arabic and English, ≥ 7 tokens), emails (also «at / dot» spelled), any URL,
`wa.me`, `t.me`, whatsapp/telegram/واتساب/تيليجرام mentions and `@handles` become «[محجوب]». Prices, quantities, dimensions and
part numbers are not touched (unit-tested). A masked message is stored masked (the raw text is admin-only), both sides get a system note,
and an attempt row is recorded (`market_mask_attempts`: user, role, kinds, source CHAT or OFFER). Users with
`market.chat.maskFlagThreshold` (default 3) attempts in the last 30 days appear in «المحادثات المُدارة ← محاولات تبادل الأرقام».
Masking cannot know a company name typed in free text; admin reads conversations for that.

**Settings** (per `docs/SETTINGS.md`, all in `/dashboard/market-settings`): `market.mode`, `market.chat.enabled` (kill-switch for the chat:
history stays readable, sending is refused), `market.chat.maskFlagThreshold`, `market.chat.messagesPerMinute`.

**Surfaces**: storefront `/market/requests/[id]` (labelled offers + «محادثة» + unread), `/market/chat`, `/market/chat/[threadId]`; customer app
`request/[id]` + `chat/`; trader portal `/dashboard/market/chat[/id]` and the request page; business app `trader/chat/` + request screen; admin
`/dashboard/market-chat` (read-only conversations, flagged users) and the mode switch.

### Invoice, payment and delivery inside the chat («الفاتورة والدفع داخل المحادثة»)

1. **Invoice**: the trader sends lines (name, qty, unit price), a delivery fee, fulfilment (delivery / pickup), preparation days, terms and validity (`POST /market/chat/threads/:id/invoices`). It appears in the thread as an `INVOICE` message. A new one supersedes the open one until it is paid; only the latest open invoice is payable. It expires after its validity (scheduler) or can be withdrawn.
2. **Pay**: the customer pays Montra from the chat: wallet, or bank / InstaPay transfer with the receipt (`/upload/receipt`) and the delivery address. Never cash to the trader.
3. **Montra confirms** from `/dashboard/market-payments` (ADMIN or FINANCE): confirm (the invoice becomes `PAID`, both sides are notified, the trader now sees the delivery address) or reject with a reason (the invoice is payable again).
4. **Delivery**: the trader marks it shipped (note); the customer confirms receipt, or it is confirmed automatically after `market.managed.autoReceiptDays`, or the customer disputes.
5. **Settlement**: after receipt (and `market.managed.holdHours`) the held money is released to the trader (less Montra's commission when `market.managed.commissionPercent` > 0). A dispute is decided by Montra: release / refund to the customer's wallet / partial.

Statuses: `OPEN → AWAITING_CONFIRMATION → PAID → SHIPPED → RECEIVED → RELEASED`, plus `SUPERSEDED`, `EXPIRED`, `WITHDRAWN`, `DISPUTED`, `REFUNDED`, `SPLIT`. Money rules: docs/MONEY.md «Managed market payments».

**Anonymity**: each party reads its own allow-list view. The customer sees «تاجر #N» and his total; the trader sees his own price only (never Montra's fee or the customer total) and the delivery address only after Montra confirmed. Invoice text goes through the same number/link masking. The e2e leak scan covers invoices, system messages and notifications.

**Commission switch**: `market.managed.commissionPercent` (default 0) is a profit switch (readiness gates, `confirmOpen`). The `openMarket` channel preset («قفل السوق») sets `market.mode` to MANAGED with the configured commission; reopening sets OPEN and 0. Preconditions: payment details configured, percent > 0.

**Settings**: `market.managed.payment.enabled`, `market.managed.autoReceiptDays`, `market.managed.holdHours`, `market.managed.commissionPercent`, `market.managed.closeCommissionPercent`.

**Surfaces**: storefront and customer app (`InvoiceCard` in the chat room: pay, confirm receipt, dispute); trader portal and business app (invoice composer, withdraw, ship); admin `/dashboard/market-payments` (queue, disputes, held, settled).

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

## Market completeness (COMPLETE-MARKET)

Backend: `open-market/market-complete.*` (module, controller, DTOs, scheduler), `market-deals.ts` + `market-deals.service.ts`,
`market-match.ts` (text matching, rescue timing, price stats), `market-phase.ts` + `market-settings.ts` + `market-insights.service.ts` +
`market-subscriptions.service.ts`, `market-alternatives.service.ts`, `market-price-intel.service.ts`, `chat/tools/market-chat-tools*`,
`used-market/used-duplicates.ts`. Pure specs: `market-deals.spec.ts`, `market-match.spec.ts`, `market-phase.spec.ts`,
`used-duplicates.spec.ts`, `chat/tools/market-chat-tools.spec.ts`. Migration `20261202100000_market_complete` (additive).

### Deal confirmation («اشتريت؟ من مين؟ بكام تقريبًا؟»)

Montra is not a party to the deal, so it asks. `MarketCompleteScheduler` (every 5 min, cron lock) sends an in-app notice + push
(«هل اشتريت القطعة؟», `metadata.partRequestId` → the request screen) **24 h after the first contact reveal**, and once more when the
request closes or expires without a final answer (`dealPromptDue`; at most 2 asks; never for cancelled requests). The request page
shows the card (`dealCard: true`) from an hour after the reveal until a final answer.

`POST /market/requests/:id/deal {outcome, traderId?, amount?}` — `BOUGHT` (one of the traders I revealed; automatic when only one;
400 `DEAL_TRADER_REQUIRED` / `DEAL_TRADER_NOT_REVEALED`), `NOT_YET` (keeps the card), `BOUGHT_ELSEWHERE`, `GAVE_UP`. `amount` is optional
(BOUGHT / BOUGHT_ELSEWHERE), rounded to the currency; 403 `DEAL_NO_REVEAL` before any reveal. One answer per request (`market_deals`,
upsert: the customer may change it). `GET /market/requests/:id` adds `deal`, `dealCard`, `revealedTraders`, and per offer
`trader.confirmedDeals`, `confirmedDeal` (my rating then carries «صفقة مؤكدة»).

The trader: an in-app notice «صفقة مؤكدة» (push → the request); inbox/history rows carry `myOffer.deal` (`CONFIRMED` + amount, or `LOST`);
`GET /trader/market/stats` adds `confirmedDeals`; `GET /trader/market/deals` lists them. Admin: `GET /admin/market/deals?market&outcome&countryCode`,
`GET /admin/market/deals/kpis?from&to&countryCode` → per market (OPEN, USED): answers, counts per outcome, `conversionPct` (bought ÷ answers),
`conversionOfRevealedPct` (bought ÷ requests with a reveal), `answerRatePct`, `gmv` per currency (self-reported). Admin reviews carry
`confirmedDeal`. Screens: storefront/customer app `DealCard`; trader portal/business app inbox badges and stats; admin `/dashboard/market-deals`,
two tiles on `/dashboard/market-dashboard`, the deal tag on the request page, «صفقة مؤكدة» in market reviews.

### No-response rescue

`OpenMarketScheduler.staleAlert` (every minute): an open, visible request with **0 offers after `market.rescueHours` (default 6) awake
hours** — 08:00–22:00 in the request country (`rescueDue` / `awakeMsBetween`, 5-minute steps) — gets, once (`staleAlertedAt`, `rescueAt`):
an admin alert whose link is `/dashboard/part-requests/:id?invite=1` (opens the invite dialog: one click to pick traders), and a customer
notice + push «لم تصل عروض على طلبك بعد» that opens the request at its alternatives.

### Alternatives and the store link

`GET /market/requests/:id/alternatives` (owner) → `{storeAvailable, store: [{line, lineName, item: {id, slug, name, nameAr, image, price,
currency, inStock}, score}], used: [listing…], acceptUsed, usedWantedId, rescueAt}`. Store matches use the **public storefront search**
(`ClientItemsService.findAll`, the price this customer sees; no pricing code touched), one best item per PART line (name match ≥ 0.6), only
where the store sells (`geo_countries.storeEnabled`). The request page shows «هذه القطعة متوفرة في المتجر بسعر X» + «اشترِ الآن» whenever a
line matches, and matching used listings when the customer accepts used parts, the rescue ran, or there is no offer yet.
Store item pages (storefront `/items/[slug]`, customer app `shop/item/[id]`) link to the request form prefilled with the item
(owner decision 2026-12-07): a quote-only item (no online price) has ONE action, «اطلب عروض أسعار لهذه القطعة» («تصلك عروض من
التجار في منطقتك. الطلب مجاني.»), and is no longer added to the cart (unpriced lines already in carts keep the cart → market flow);
a priced item shows «قارن بأسعار تجار آخرين». The link is `/market?from=item&title=&brand=&categoryId=&quantity=&photo=` (app
`request/new` with the same params, `photoUrl` for the photo): name (Arabic first), linked brand, category, quantity and the main
photo when it is one of our own uploads; `from=item` starts a fresh draft, the delivery place stays the account's / last one
(`frontend-client/lib/market/item-request.ts`, `apps/customer/src/features/market/itemRequest.ts`). The saved draft shape
(`montra.market.draft`) is unchanged apart from an optional `acceptUsed`.

### «أقبل قطعًا مستعملة»

`POST /market/requests` takes `acceptUsed: boolean` (kept on repost). The scheduler (`announceToUsedSellers`) opens a used-market «مطلوب» ad
on the customer's behalf in the used category most common among matching live listings, so the wanted-ad matching tells those sellers
(in-app + push); the request links to it (`usedWantedId`). Wanted-ad caps apply (then only the listings on the request page remain).

### Legacy price options (deprecated)

Every UI now prices **by line only** (a single-part request is one line; an old options-only offer is shown as one price, its total).
The backend still accepts `options` from old app versions on single-line requests and still writes `options = [{price: total}]` on line
offers so those versions show a price. Remove `options` from the DTO once app versions before this release are gone.

### Trader profit switch (`market.phase`)

Admin → «تحقيق الدخل في السوق المفتوح» (`/dashboard/market-settings`; `GET|PATCH /admin/market/settings`, SystemSetting rows
`market.phase`, `market.freeOffersPerMonth` (20), `market.subscriptionPrices` ({EG: 500}), `market.rescueHours` (6)). Default **OPEN**:
free and unlimited, no meter anywhere.
- **QUOTA**: traders without a subscription send at most `freeOffersPerMonth` NEW offers per calendar month (UTC; edits stay free); then
  402 `MARKET_QUOTA_EXCEEDED` with `{limit, resetsAt, upsell}` → the apps open the plan screen.
- **SUBSCRIPTION**: the same quota, and subscribers' offers are **ranked first** (`rankOffers`, stable; badge «تاجر مشترك»).
Subscriptions reuse the provider pattern and its pure rules (`providers/provider-policy.ts`: `effectiveTier`, `offerGate`, `quotaView`,
`subscriptionPeriod`, `cleanPrices`; no provider file changed): `GET /trader/market/plan` (phase, usage meter shown only when phase ≠ OPEN,
price, methods, bank details, history), `POST /trader/market/subscription {months, method: WALLET|BANK_TRANSFER}` (wallet: instant,
EGP only; transfer: then `POST …/subscription/:id/receipt {proofImageUrl}`), `POST …/:id/cancel`. Admin: `GET /admin/market/subscriptions?status`,
`POST …/:id/approve|reject`, `GET /admin/market/subscribers`, `GET|PATCH /admin/market/traders/:id/plan {tier: FREE|SUBSCRIBED|EXEMPT}`.
Screens: trader portal `/dashboard/market/plan` + `UsageMeter`, business app `trader/market-plan` + `UsageMeter` (push `market-plan`),
admin settings / subscriptions / subscribers tabs and the plan block on the trader page.

### Price intelligence

`GET /admin/market/prices?from&to&countryCode&q|itemId&key&limit` → groups by normalized part name (`partKey`) and currency: data points,
distinct offers, min / median / max **unit** price (line offers: each priced line except alternatives; option offers: cheapest ÷ quantity);
`key` adds the points behind one group (drill-down). `GET /admin/market/prices/export` → CSV (UTF-8 BOM, formula-injection safe), groups
or one group's points. Up to 20,000 newest offers per query (`truncated`). Admin page `/dashboard/market-prices`.
Customer hint: per offer `marketHints: [{line, near, median, count}]` when the country has **≥ 5 data points** (last 180 days, cached
10 min) and the unit price is within 15 % of the median → «السعر قريب من متوسط السوق» on the offer card (storefront, customer app).

### WhatsApp bot (`chat/tools/market-chat-tools*.ts`)

Added to the bot's tools (`whatsapp/whatsapp-bot-tools.ts` composes them; ModuleRef lookup, no module cycle):
`prepare_quote_request {lines[], description?, countryCode?, city?, category?, acceptUsed?, useChatPhotos?}` → `needs: [lines|countryCode|category]`
or a draft summary; `confirm_quote_request {draftId}` → `OpenMarketService.createRequest` (source `WHATSAPP`, every cap applies);
`prepare_technician_request` / `confirm_technician_request` → `ServiceJobsService.createJob` (resolved lazily; source `WEB` until
service-jobs accepts `WHATSAPP`); `get_my_requests` («حالة طلباتي»: last 5 requests with offers and best price, last 5 jobs).
A line that is a catalogue product (its `itemId`, or its exact catalogue name) makes the request for that product, and its category
is not asked for. **From a product's page:** the site's and the app's WhatsApp buttons (`WhatsAppAsk`) write the product, the quantity
and its `/items/<id>` link; the assistant reads the link (`chat/agent/asked-item.ts`) and answers about that very product, with no
search and no «which one?».
Safety: a chat **linked** to a Montra account is required (else `howToLink`); the model never passes a user/chat id; photos the linked
customer sends are uploaded and attached (last 2 h, ≤ 6); drafts live 30 min and are bound to the chat and account; **confirm is refused
(`NEEDS_CONFIRMATION`) unless the customer wrote after the draft was prepared** (`confirmAllowed`, `lastInboundAt`), so prepare + confirm in one
turn is impossible; each draft posts once. Note: `docs/SERVICES.md` does not yet document `createJob` as the stable public create method.


## Response speed (growth item 2)

All market timings are admin settings (`/dashboard/market-settings`, no deploy): `market.whatsappFallbackMinutes` (20), `traderReminderHours` (3),
`customerWhatsappBatchMinutes` (30), `staleAlertHours` (2), `requestTtlHours` (72), `reviewRequestDelayHours` (72), `traderDealAskHours` (48).
Read through the 30 s settings cache; defaults equal the old constants (a drift test pins them).

**Auto-widening** (`OpenMarketScheduler.widen`, every minute, same country only): an open, visible request with fewer than `widenMinOffers` (2)
active offers `widenAfterMinutes` (60) after its last dispatch is sent to up to `widenMaxExtraTraders` (15) more traders of its country and
category family; at most `widenMaxSteps` (2) times (`PartRequest.widenSteps/widenedAt`). Each step alerts the admins (`MARKET_WIDEN`).
Switch off with `market.widenEnabled=0`.

**Founding traders** («التاجر المؤسس»; was «التاجر المؤسس», growth item 1; supplier rules in `market-founding.ts`, programme rules in
`backend/src/traders/founding-partners.ts`, service `founding-partners.service.ts`; admin page `/dashboard/founding-partners`). One programme, two kinds,
**off by default and switchable from the admin dashboard, no deploy**:
- Settings (registry, domain «الأسواق»): `founding.enabled` (master switch, **0**), `founding.autoAssign` (1; works only while enabled),
  `founding.maxSuppliers` (10) and `founding.maxFactories` (5) **per country**, `founding.supplierMonths` (12), `founding.factoryMonths` (12).
  Back-compat: a supplier cap / period saved under the original `market.foundingMaxPerCountry` / `market.foundingFreeMonths` keeps applying until the new key is
  saved; with the programme OFF and nothing saved, suppliers keep the original behaviour (50 seats, 12 months). Existing flags/rows are untouched.
- **Supplier founding** (`TraderProfile.isFoundingTrader`/`foundingSince`, columns keep the old name): SUBSCRIBED open-market plan for `supplierMonths`
  (never shortens a longer paid period, never touches EXEMPT), priority dispatch (below), badge, welcome notice (`market.founding.welcome`, template
  `montra_trader_welcome`). Revoking clears the flag only; the plan the supplier already has stays.
- **Factory founding** (`isFoundingFactory`, `foundingFactorySince`, `foundingFactoryUntil` = since + `factoryMonths`, recorded so a future factory subscription
  can read it): a «تاجر مؤسس» badge where the factory's own identity is shown (trader portal home, admin factory page/lists) and **priority in the cabin
  fallback chain among factories quoting the SAME cost** (`prioritiseFoundingFactories`, `CabinMarketPricingService.buildChain`): equal-cost groups keep their
  chain positions, a founding factory only moves ahead of equally priced rivals, never ahead of a cheaper or dearer one. Prices, margins and the
  worst-cost rule are untouched; customers never see factories (cabin-manufacturer-view / customers-never-see-suppliers), so no customer-facing badge.
  Priority and badge do not expire with `foundingFactoryUntil` (only the date is recorded).
- **Seats** (`founding_slots`, migration `20261214120000_founding_partners`): one numbered seat per (kind, country), unique `(kind, countryCode, slot)` and
  `(traderId, kind)`. A grant takes the lowest free seat and flips the flag in one transaction; two simultaneous grants cannot take the same seat, so the cap
  can't be over-granted (retries on the unique collision). Manual and automatic grants both take seats; revoke deletes the seat and frees it. The migration
  backfills a seat for every existing founding supplier.
- **Automatic assignment**: the approval point is `TradersService.updateByAdmin` when an account turns verified **and** active (suppliers and cabin
  factories alike, from the trader/factory admin pages). With `founding.enabled` + `founding.autoAssign`, each kind the account holds (`isSupplier` /
  `isCabinManufacturer`) gets a seat if its country's cap isn't reached, in approval order. Never fails the approval. The partner gets a notice
  (`market.founding.welcome` / `market.founding.factory.welcome`).
- **Admin**: «التجار المؤسسون» (`GET /admin/founding`, `POST|DELETE /admin/founding/:traderId/:supplier|factory`): switches, caps, months, seats used/total per
  kind per country, partners with kind/since/until/how, manual grant (refused when the country is full) and revoke. The supplier toggle on the trader pages
  (`PATCH /traders/admin/:id {isFoundingTrader}`) and the factory button on `/dashboard/cabin-manufacturers/[id]` use the same service and seats.
- Priority dispatch: a new request goes to matching founding traders first and to everyone else after `market.priorityWindowMinutes` (10), or sooner when
  every founding trader that was told declined. Skipped (everyone at once) when `market.priorityEnabled=0` or fewer than `market.priorityMinFounding` (3)
  founding traders match, so nobody waits for nothing. `PartRequest.priorityReleaseAt` holds the pending release; `OpenMarketDispatcher.releasePriority`
  releases (atomic claim, one release per request); backfill and widening skip a request while it is held.
- «تصلك باقتك تنتهي»: `market.planExpiryNoticeDays` (30) before `subscribedUntil` one notice per period (`MarketTraderPlan.expiryNoticeFor`, reset on
  renewal; template `montra_plan_expiring`). EXEMPT plans never end.
- Badge «تاجر مؤسس» (suppliers): offer list and detail (web, customer app), public trader page, the trader's own plan page (portal, business app), admin trader pages. (Factories: portal home + admin only.)

**Reach line** («اتبعت لـ N تاجر، شافه M، وجالك K عرض»): `GET /market/requests/:id` returns `reach { sentTo, seenBy, offers }` (counts only, no trader
identity). Shown on the web request page, the customer app request screen and (with widening state) the admin request detail.

## Featured placement («ظهور مميز», growth item 8 — infrastructure, off by default)

A trader can be featured in one category of their country for a fixed period (`MarketFeaturedPlacement`, migration
`20261209800000_featured_placement`; rules in `open-market/market-featured.ts`, flow in `market-featured.service.ts`).

- **Switch:** `market.featuredEnabled` (profit switch, default `0`). While off: `GET /trader/market/featured` answers `{ enabled: false }` and the
  portal/app hide every entry; `POST /trader/market/featured` answers 409 `FEATURED_OFF`; customers see no badge and no ranking change
  (`MarketInsightsService.featuredIds` returns nobody without reading placements). Admins can still create placements (to test); they have no public
  effect and the trader is not notified.
- **Price:** `market.featuredPrices` per country, optionally per category: `{ "EG": { "*": 300, "<categoryId>": 500 } }` (a plain number = every
  category), monthly, in the country currency; × months (1–12). No price → 400 `FEATURED_NOT_AVAILABLE`. Edited on `/dashboard/market-settings`.
- **Capacity:** at most `market.featuredMaxPerCategory` (3) different traders booked (ACTIVE, `endsAt` in the future) per category + country; a
  trader already featured there may extend. Checked on purchase, approval and manual creation under a row lock on the category (409 `FEATURED_FULL`).
  A pending bank transfer does not hold a slot.
- **Payment** (same flow and helpers as the market subscription, no parallel payment logic): wallet = instant, one idempotent DEBIT
  (`market-featured:<id>`, or `market-featured-client:<trader>:<key>` with a client idempotency key, which replays a retry); wallet currency only
  (`WALLET_CURRENCY`), else bank transfer → receipt (`POST …/featured/:id/receipt`) → admin approve/reject. Manual (`method ADMIN`) is free.
  Only one of the trader's own categories can be bought (400 `FEATURED_CATEGORY`). Team members see prices and status, never buy.
- **Period:** starts now, or when the trader's current placement in the same category + country ends (`subscriptionPeriod`). "Expired" is not
  stored: an ACTIVE row past `endsAt` simply stops counting. Admin «إنهاء الآن» sets CANCELLED with `endsAt = now` (no automatic refund; refund
  from the wallet admin screen if needed).
- **Effect (only while on):** a placement in category C applies to requests in C or a sub-category of C, in the same country.
  - Ranking of the offers on a request (`customerExtras`, after the subscriber ranking): **the cheapest ACTIVE offer always stays first**, then the
    offers of featured traders (their previous relative order), then the rest. Every offer stays listed; a cheaper offer is never hidden or pushed
    below a featured one except the cheapest itself, which is pinned first.
  - Badge «مميز» (`offer.featured`) on the offer list and offer detail (web, customer app).
  - There is no public category directory of part traders yet, so trader lists are not affected; the invite-candidates list is admin-only.
- **Surfaces:** admin `/dashboard/market-settings` (switch, cap, prices; tab «الظهور المميز»: receipts, approve/reject, end, manual placement);
  trader portal `/dashboard/market/featured` (entry on the plan page while on); business app `trader/market-featured` (entry on the plan screen
  while on; push `market-featured`).
- **Endpoints:** `GET|POST /trader/market/featured`, `POST /trader/market/featured/:id/receipt|cancel`; `GET|POST /admin/market/featured`,
  `POST /admin/market/featured/:id/approve|reject|end`.
## Trader performance report (growth item 6)

Pure rules in `backend/src/open-market/trader-report.ts` (unit-tested), queries in `trader-report.service.ts`, monthly job in
`trader-report.scheduler.ts`. Surfaces: trader portal `/dashboard/market/report` (linked from the market page), business app
`trader/market-report` (linked from the market list; push `market-report`), admin trader page «تقرير أداء التاجر».

API: `GET /trader/market/stats?period=current|previous` adds `month` to the old numbers; `PUT /trader/market/monthly-report {enabled}` (owner);
`GET /admin/market/traders/:id/report?period=…` (admin).

The period is a calendar month in the trader's **country time zone** (`Country.timezone`), `[start, end)`. Every metric counts the dispatch
rows created for the trader in the period:

| Metric | Definition |
|---|---|
| received («وصلك») | dispatch rows created in the period (category match, widening, backfill, admin invite — every way a request reached him) |
| seen («شفت») | of those, `seenAt` set **or** an offer sent (an offer implies he saw it, e.g. from a WhatsApp link) |
| replied («رديت») | of those, the trader sent an offer (whenever he sent it). A decline («غير متوفر») is **not** a reply |
| chosen («اختاروك») | of the replied ones, the customer revealed the trader's contact on his offer (`PartOfferContactReveal`) |
| response time | **median** of `offer.createdAt − dispatch.createdAt`, whole minutes (two middle values averaged, rounded) |
| missed | received, no offer, not declined, not hidden by moderation, and the request is over (status not OPEN or past `expiresAt`); newest first, capped by `growth.traderReportMissedLimit`, `missedCount` is the full count |
| rank | among **peers**: active traders of the same country who have the trader's primary category (his first chosen category) and received ≥ 1 request in the period. Order: requests replied to (more is better), then reply rate. `rank = 1 + peers strictly better` (ties share a rank), `of` includes the trader; null with no peer |
| shopRequests | requests created in the period whose attribution is the trader's shop QR sticker (growth item 5) |

**Monthly summary**: `TraderMonthlyReportScheduler` (every 10 min, cron lock `trader-monthly-report`). Per country, from day
`growth.traderReportDay` (1) at hour `growth.traderReportHour` (10, local) until the end of the month, outside quiet hours, each active
trader without a `TraderMonthlyReport` row for last month is handled once: the row is claimed first (unique trader + month), then
- opted out (`TraderProfile.monthlyReportOptOut`) → `SKIPPED_OPT_OUT`;
- fewer than `growth.traderReportMinReceived` (1) requests → `SKIPPED_LOW`;
- otherwise `SENT`: in-app notice + push (`market.monthly.report`) and the WhatsApp template `montra_trader_monthly` (`WA_TPL_TRADER_MONTHLY`)
  when WhatsApp is on; with WhatsApp off (or the template not set) an email to the account's address when SMTP is configured.

`growth.traderReportEnabled=0` stops the message; the report pages stay.


## Trader reply by signed link («رد بلا تسجيل», concierge item 2)

Most traders will not register or open an app, but they do answer when asked for a price on WhatsApp. Every dispatch (one
`PartRequestDispatch` = one request × one trader) therefore carries a **signed link** `https://<site>/r/<token>`: a one-screen
mobile page (`frontend-client/app/r/[token]`) with the request (photos, signed voice note, description, lines; customer contacts
masked exactly as in the app), a price per line, availability («متوفرة الآن» / «محتاجة X أيام»), a note and one send button, or
«غير متوفر» with the existing decline reasons. At the end: «نزّل التطبيق وشوف كل طلباتك» (`market.traderLinkAppUrl`, default `/download`)
and «عندي حساب — افتح الطلب في حسابي» (the trader portal request page) for people who do use the app.

**Token** (`open-market/trader-link.ts`): `<dispatch id, 32 hex>.<expiry, base36 epoch seconds>.<22-char HMAC>`; HMAC-SHA256 under the
JWT secret with a purpose prefix (`trader-reply-link:v1`), truncated to 128 bits, compared in constant time (same family as
`auth/otp/phone-proof.ts`). It is **stateless** on purpose: nothing to store or sweep, and every call reloads the dispatch row, so the
request and the trader always come from the database, never from the caller. A dispatch is unique per (request, trader), so the link is
bound to exactly one trader and one request. Revocation without a table: the link dies when the request leaves OPEN / expires / is hidden,
when the trader is disabled, muted or anonymised, when its reply budget is spent, or when the edit window closes. A hashed-token table
was rejected: it would add writes to every dispatch (thousands per request) for no capability the stateless design lacks.

**Endpoints** (public, no JWT, `Cache-Control: private, no-store`, `Referrer-Policy: no-referrer`): `GET|PUT|POST /public/market/r/:token[/offer|/decline]`.
`TraderLinkService` only validates the link and then calls the SAME `OpenMarketService.traderGetRequest` / `submitOffer` / `declineRequest`
the apps call, so the quota (402 `OFFER_QUOTA_*`, shown nicely with an «افتح التطبيق» button), daily cap, PRO-price rule, muted-trader rule,
`seenAt` stamping, price history and customer notifications are identical. Files cannot be attached from the link. Responses: `404 LINK_INVALID`
(forged, tampered, unknown: indistinguishable), `410 LINK_EXPIRED`, `410 LINK_CLOSED`, `409 LINK_USED`, `429`.

**Limits** (settings, no deploy): `market.traderLinkTtlHours` (72), `market.traderLinkMaxReplies` (3: the first reply + edits; 1 = send once),
`market.traderLinkEditWindowMinutes` (60; 0 = no edits), `market.traderLinkAppUrl`. After the first reply the link only edits inside the window and
never beyond the reply budget. Rate limit: 40 calls/minute per IP + link (in memory) and the Nest throttler per IP (60 views, 20 writes per minute).

**Audit**: `trader_link_uses` (dispatch, trader, action `VIEW|OFFER|EDIT|DECLINE|DENIED_*`, salted IP hash, user agent, time) — one row per call once the
signature is valid. The token itself is never stored or logged. Admin trader list: «الرد: بالرابط / بالتطبيق / رابط + تطبيق».

**Delivery**: the dispatcher adds `metadata.replyUrl` to the in-app notice; the scheduler's WhatsApp fallback sends `montra_part_request_link` with the token as
the button suffix when `WA_TPL_PART_REQUEST_LINK` is set, else the old `montra_part_request` with the request id.

**Opens the app when installed**: the link is an app link of the business app (`/r/` on the storefront host; see `mobile/README.md` «Trader reply link»): installed + signed
in as that trader → the request screen in the app (`GET /trader/market/reply-link/:token` resolves the token to the request id for its own trader only; another account gets
404 and the web page); not installed, light trader, signed out or expired → the web reply page. Activates from the next APK/IPA build and once the storefront's
`apple-app-site-association` / `assetlinks.json` list the business app; the web page covers everything until then.

**«تاجر خفيف» (light trader)**: `POST /traders/admin` with `light: true` (admin «تاجر جديد» → «تاجر خفيف (واتساب فقط)») needs only name, phone, governorate and
categories; company name defaults to the name. It creates the normal `User` + `TraderProfile` (so dispatch, offers, ratings and history all work) with an unusable
random password and `TraderProfile.lightAt`. It gets requests on WhatsApp (no device, so the fallback goes out at once) and answers by link. When the same phone later
signs in by OTP (business or customer app, `auth/phone-auth.service.ts`) it signs in to the SAME account (`lightClaimedAt` is stamped, history and ratings kept); the
OTP proves the phone and the account has no email or password to hijack, so the email-account anti-takeover rule does not apply.

## Concierge: a request from any channel («الكونسيرج», concierge item 1)

Customers who write on WhatsApp or call should not be turned away. An admin (role ADMIN only, rate-capped by `market.conciergeRequestsPerHour`,
default 40/hour) opens the request for them:

- **WhatsApp inbox** (`frontend-admin/app/dashboard/whatsapp`): inbound photos and voice notes are kept (≤5 MB, private storage dir
  `whatsapp-media`, never public) and shown through short-lived signed links (`/whatsapp/media/:id`, 1 hour). «افتح طلب» opens a prefilled form
  (phone from the chat, several items, tick the photos / voice to attach). **Calls:** `/dashboard/concierge` (phone, country, governorate, items).
  Both post to `POST /admin/concierge/requests`, which runs the SAME `OpenMarketService.createRequest` as the apps (source `WHATSAPP` or the new
  `PHONE`, additive `createdByAdminId`, no daily cap for admins). Chosen photos / voice are COPIED into the customer's market files
  (`MarketFilesService.uploadMedia`), so `assertOwnMedia` still holds. Files that are too large or invalid are skipped and reported.
- **Shadow account**: a phone with no user gets one (`isShadow`, `loginPhone` E.164, unusable password, no email). The first phone-OTP sign-in
  with that number takes over the SAME account (`claimedAt` set). Only the OTP proves ownership of the number: an email account that adds this
  phone still gets a Conflict, there is never an email merge.
- **Tracking link** (`open-market/request-track-link.ts`): stateless HMAC token `<request id>.<expiry>.<mac>` (purpose `request-track-link:v1`), TTL
  `market.trackLinkTtlHours` (default 168). `GET /public/market/t/:token` returns the request as the customer sees it signed in, with trader contacts
  masked; `POST /public/market/t/:token/offers/:id/contact` is the explicit reveal tap (same logic and trader notice as the app). Per-IP+link
  rate limit, `404 LINK_INVALID` (forged / tampered), `410 LINK_EXPIRED`, never cached, never indexed (`/t/` is disallowed in robots).
  The page (`frontend-client/app/t/[token]`) offers «افتح في حسابي» → phone sign-in when the account is still a shadow.
- **Notification**: template `montra_request_tracking` (docs/WHATSAPP_TEMPLATES.md, env `WA_TPL_REQUEST_TRACKING`); inside the 24h window without
  the template a plain text carries the link; with neither, the response says `notified: {sent:false, reason}` and the admin copies the link.
- **Attribution**: `PartRequestAttribution` (surface WHATSAPP / PHONE) with a channel the admin may override plus an optional campaign; the PHONE
  channel is counted in the growth KPIs.
- **Retention**: whatsapp media files stay while the message exists (no auto-delete yet); the chat history purge should delete them (follow-up).

## Unmet demand + «دوّر على مورّد» (concierge item 4)

Any request that closed or expired with **no offers**, or with **one offer the customer neither contacted nor bought**, enters a list for admins
(`GET /admin/market/unmet`, page `/dashboard/supplier-tasks`). Rules live in `open-market/unmet-demand.ts` (pure, tested): the look-back is
`market.unmetWindowDays` (default 30); a request is unmet when it ended with 0 offers, or with exactly 1 offer and no contact reveal / BOUGHT answer. Groups are
**category + governorate + part** (part = the first two meaningful words of the title, normalised; simple keyword matching, no NLP) with the request count and the latest request.

- **Task**: «مهمة: دوّر على مورّد» creates a `SupplierTask` (`OPEN | IN_PROGRESS | TRADER_ADDED | NONE`; assignee = an admin; `traderId` once linked). One
  active task per group. `NONE` = «مفيش مورّد» (reopenable). It shows in the ops inbox as `supplierTasks` (approvals registry) and on the page above.
- **Add a trader from a task**: «ضيف مورّد» opens `/dashboard/traders/new?taskId=…` pre-filled with the country and category; after the trader (a light one
  is fine) is created the page calls `POST /admin/market/supplier-tasks/:id/trader`. The trader then receives the **newest open requests** in the same category +
  governorate through the normal dispatcher backfill (`PartRequestDispatch` with `backfill`), at most `market.supplierTaskBackfillMax` (default 10).
  The customer is not messaged by this step; they simply get a new offer if the trader replies.

## «مونترا كوسيط» (concierge item 3)

Switch: `market.concierge.enabled` **per country** (JSON map, default off, switchable off at any time; off = every concierge endpoint answers
`403 CONCIERGE_OFF`, Montra offers already made stay visible and fulfilable). Money paths follow the existing settings: wallet / bank transfer, **no payment gateway**.

- **Add an offer for a trader who quoted on WhatsApp** (`POST /admin/concierge/offers`, role ADMIN, page `/dashboard/concierge-offers`): the request must be open and
  single-line; the trader (light or registered) must serve the request's country. `display: TRADER` shows it under the trader's name at their price;
  `display: MONTRA` shows it as «مونترا» at the sell price. Either way the row is `source = CONCIERGE` with `createdByAdminId` — internal, admin-only,
  and the offer does **not** count against the trader's monthly quota or daily cap.
- **Margin**: default `market.concierge.marginPercent` per country, editable per offer (percent or explicit sell price, never below cost; no default and none
  given → `MARGIN_REQUIRED`). Cost, sell and margin are stored on `PartOffer` and copied to `MarketDeal` (decimals follow the country currency, no hardcoded EGP).
- **What each side sees**: the customer a «مونترا» card, the sell price, and Montra's number (`market.concierge.contactPhone` per country) — never the trader's
  name or number; "choose" is «اطلب عبر مونترا» and there is nothing to rate or report. The trader sees the price **they** quoted (the cost), never the sell price
  or margin. `source`, `createdByAdminId`, `montraBranded`, `costAmount`, `sellAmount`, `marginAmount` are stripped from every non-admin payload
  (`withoutInternals`, `traderOwnOffer`); the chatbot's reveal masks the name too.
- **A deal is recorded when the customer picks a Montra offer** (`revealContact`): `MarketDeal` BOUGHT, source CONCIERGE, `fulfilmentStatus PENDING_PICKUP`. The reveal
  row is created with the trader-ask and review-request steps already done, so the real trader is not asked «هل تمت الصفقة؟» and the customer is not asked to rate.
  The customer cannot overwrite it from «هل اشتريت؟» (`409 DEAL_MONTRA`).
  Choosing a second Montra offer later replaces a deal that is still `PENDING_PICKUP` (or `CANCELLED`), never one already `PICKED_UP` / `DELIVERED`
  (`montraDealLocked`): that would reset the fulfilment and swap the recorded price and margin.
- **The trader's deals list** (`GET /trader/market/deals`) shows a Montra deal at the price the trader quoted (`costAmount`, `traderDealAmount`), never the
  sell price. A Montra deal Montra **cancelled** is not a sale: it leaves the trader's deals list, the «صفقات مؤكدة» counts (offer card, trust profile)
  and the growth funnel's confirmed deals / margin (`NOT_CANCELLED_DEAL`).
- **Signed link and Montra's offer**: when Montra entered the trader's offer, the trader's reply link shows it as done (no edit form): only Montra changes it.
- **Fulfilment** (admin, `PATCH /admin/concierge/deals/:id`): `PENDING_PICKUP → PICKED_UP → DELIVERED`, or `CANCELLED` from either open state; who and when are stamped. No skipping.
- **Report**: `GET /admin/concierge/report` — per week, offers entered by admin as a share of all offers, how many were Montra-branded, plus sales and margin per currency.
- **Limits**: single-line requests only (a multi-line quote keeps the trader link); the offer lasts 24 h by default (1–168).
- **Consent policy for registered traders**: a *light* trader (WhatsApp-only) agreed when they quoted on WhatsApp. For a **registered** trader the admin must tick
  «التاجر وافق» (`traderConsent`), otherwise `400 CONSENT_REQUIRED`. Ops should confirm the consent in writing on WhatsApp before ticking it; selling a trader's
  price under Montra's name is never done without it. No WhatsApp template is added or changed by items 3 and 4.
