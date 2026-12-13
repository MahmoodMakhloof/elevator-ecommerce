# سوق المستعمل (Used / surplus market)

Classifieds for used elevator equipment and parts, and for traders' new-old stock (فائض مخزون).
Montra is **not a party** to the sale (same model as the open market): the buyer taps «تواصل», which
records a reveal and returns the seller's phone/WhatsApp; the buyer may rate the seller 24 h later.

Backend: `backend/src/used-market/` · Migration: `20261201200000_used_market` (new tables only) ·
Settings: admin → الإعدادات → «سوق المستعمل» (`usedMarket.*` in `settings/settings-registry.ts`). Categories: admin → سوق المستعمل → الأقسام.

## Rules (pure, `used-market/used-policy.ts`, spec `used-policy.spec.ts`)

OLX-style: **anyone signed in sells and buys** (customer, technician, company, provider, trader, factory) — no verification.
Selling = photos → category → title → description → price → publish; the seller marks it «مباع» when sold.

| Topic | Rule |
|---|---|
| Categories | One admin-managed list (`used_categories`: slug, nameAr/nameEn, icon, `safetyCritical`, sortOrder, isActive), seeded by the migration with: مصعد كامل مفكك، ماكينات وموتورات، كنترولات، أبواب، كبائن، سكك، حبال (safety)، قطع سلالم متحركة، قطع الأمان (safety)، أخرى. Admin adds, renames, reorders, disables; a category with listings cannot be deleted. `GET /used/categories` (public). |
| Listing — required | 1–10 photos (our uploads only: `open-market/media-url.ts`, 400 `MEDIA_NOT_ALLOWED`), `categoryId` (active, 400 `UNKNOWN_CATEGORY`), title, description, price (always; `priceMode` FIXED or NEGOTIABLE = «قابل للتفاوض»; rounded to the country currency), country (pre-filled from the account; must be enabled) + optional region. |
| Listing — optional («تفاصيل إضافية») | condition (`WORKING_TESTED, NEEDS_SERVICE, FOR_PARTS, NEW_SURPLUS`), brand, model, year, quantity, city, up to 3 private documents (`POST /market/files`, e.g. an inspection certificate). |
| Anti-spam | The same for everyone: `usedMarket.maxActive` (30) live listings (PENDING_REVIEW/ACTIVE/RESERVED; 429 `USED_LISTING_CAP`) and `usedMarket.postsPerDay` (10) new listings per rolling 24 h (429 `USED_DAILY_CAP`). `GET /used/me/eligibility` returns `canList` + `blockedBy`. |
| Safety | A listing in a `safetyCritical` category: policy APPROVAL (default) → waits as `PENDING_REVIEW` for an admin (certificate optional but encouraged); BLOCK → 400 `SAFETY_BLOCKED`. Safety disclaimer on those listings everywhere. Safety words in the text of another category (جافرنير، باراشوت، فرامل…) only set `safetyFlag` (admin hint), never hold the listing. Editing category, text, photos or documents of an approved safety listing sends it back to review. |
| Status | `ACTIVE ↔ SOLD`: a prominent «تم البيع» on my listings and on the listing page (owner); «إعادة النشر» (`POST …/renew`) relists a SOLD or EXPIRED listing (or extends a live one within 7 days of expiry). RESERVED stays optional. Expiry after `usedMarket.listingDays` (60), notice 3 days before. Seller delete = soft (`removedAt`). |
| Masking | Title, description, brand, model have phones/links/e-mails masked (`open-market/contact-mask.ts`) for everyone except the seller, admins and buyers who revealed. Wanted-ad text is always masked for sellers; a reply's note until the buyer reveals that replier. Photos and files cannot be masked. |
| Reveal | `POST /used/listings/:id/contact`: not your own listing, seller not muted; at most `usedMarket.revealsPerDay` (30) new reveals per buyer per day (429 `USED_REVEAL_CAP`). Returns phone, WhatsApp, wa.me link, unmasked text and documents; the seller gets a «مشترٍ مهتم» notice. |
| Rating | `POST /used/reveals/:revealId/review` — open-market rules (`market-policy.ratingDecision`): from 24 h after the reveal, never yourself or a seller using your phone, accounts < 14 days stored but not counted, one per reveal. Seller rating = each buyer once. Reminder push 3 days after the reveal. |
| Wanted «مطلوب» (secondary) | `POST /used/wanted` (optional category; ≤ `usedMarket.wantedMaxOpen` open; expires after `usedMarket.wantedDays`). Sellers with live listings in that category and country (any live listing when no category; verified first, then rating; ≤ `usedMarket.wantedNotifyMax`) get an in-app notice + push. **No WhatsApp** (no approved template fits). Sellers reply with a live listing and/or a note; the buyer reveals a replier and may rate them. |
| Reports | `POST /used/reports {targetType: LISTING|SELLER|WANTED, reason, note?, listingId?|sellerUserId?|wantedId?}` — market-report reasons, daily cap, repeat returns the open report; own table `used_reports`. |
| Featured | `featuredUntil` + settings `usedMarket.featuredEnabled/featuredPrice/featuredDays`. Paid: the seller asks (`POST /me/platform-charges/used-featured`), pays the invoice by wallet or receipt, and confirming sets `featuredUntil` (docs/MONEY.md §3). Admins can still feature by hand (`days`, 0 removes). The switch cannot be turned on without a price and a duration. |

## API

Public (`@Public`, optional session): `GET /used/meta`, `GET /used/categories`, `GET /used/listings?q&categoryId&brand&condition&minPrice&maxPrice&countryCode&regionId&sellerId&sort=newest|priceAsc|priceDesc&page&limit`,
`GET /used/listings/:id`, `GET /used/sellers/:userId`, `GET /used/sitemap`. Never any contact data.

Signed in (CUSTOMER, TRADER, CABIN_MANUFACTURER; per-user throttle): `GET /used/me/eligibility|listings?status|favorites|contacts`,
`POST /used/listings`, `PATCH /used/listings/:id`, `POST /used/listings/:id/status {ACTIVE|RESERVED|SOLD}`, `POST …/renew`, `DELETE …`,
`POST|DELETE /used/listings/:id/favorite`, `POST /used/listings/:id/contact`, `POST /used/reveals/:id/review`, `POST /used/reports`,
`GET /used/wanted?countryCode&categoryId&matching=1`, `GET /used/wanted/mine`, `GET /used/wanted/replies/mine`, `POST /used/wanted`, `GET /used/wanted/:id`,
`POST /used/wanted/:id/close`, `POST /used/wanted/:id/replies {listingId?, note?}`, `POST /used/wanted/replies/:replyId/contact`.

Private documents reuse the open-market private files: upload `POST /market/files` (PDF/images/…, 10 MB), open with
`POST /market/files/:filename/link`. `MarketFilesService.mayView` also lets a buyer who revealed a listing open its documents.

Admin (`/admin/used`, ADMIN): `GET|POST categories`, `PATCH|DELETE categories/:id`, `POST categories/reorder {ids}`, `GET listings?status(…|HIDDEN|FRAUD)&categoryId&countryCode&q&safety&sellerId`, `GET listings/:id`, `POST listings/:id/approve|reject{reason}|hide{reason}|unhide|fraud{reason,muteSeller}|feature{days}`,
`GET sellers/muted`, `POST sellers/:userId/mute{reason,until?}|unmute`, `GET wanted`, `GET wanted/:id`, `POST wanted/:id/hide|unhide`, `GET reviews`, `PATCH reviews/:id/visibility`,
`GET reports?status&targetType&countryCode`, `POST reports/:id/resolve {action: DISMISS|NONE|HIDE_CONTENT|MUTE_SELLER|MARK_FRAUD|HIDE_REVIEW}`, `GET kpis?from&to&countryCode`
(new listings, reveals, sold rate, pending, open reports, wanted ads/replies, muted sellers, ratings, by category/country/status, per day).

Scheduler (`used-market.scheduler.ts`, every 5 min, cron lock): expire listings, warn 3 days before, expire wanted ads, rating reminders.

## Notifications (push `data.screen`)

In-app `SYSTEM_ALERT` notices mirrored as Expo pushes (`metadata.usedListingId|usedWantedId|usedRevealId`):
`used-listing` → `/used/[id]` (approved, rejected, hidden, expiring, expired, contacted), `used-wanted` → `/used/wanted/[id]` (wantedMatch, wantedReply),
`used-contacts` → `/used/contacts` (rateSeller). Same routes in the customer app and the business app (every mode). Messages: `used.*` in `backend/src/i18n`.
Account deletion removes the user's listings (`removedAt`, text and documents cleared), closes open wanted ads and deletes saved listings.

## Surfaces

| Surface | Where |
|---|---|
| Customer app | Account → «سوق المستعمل»: `app/used/*` (browse by category, listing + «تواصل»/save/share/report/rate, one-screen «بيع شيء» form, «تم البيع» / «إعادة النشر», mine, saved, contacted, seller page, «مطلوب» list/new/detail/reply). Guests browse; actions ask for sign-in. |
| Business app | More → «سوق المستعمل» in trader, factory and «خدمات» modes: the same `app/used/*` screens. |
| Storefront | `/used` (+ header/drawer link), `/used/[id]` (SSR, metadata, Product JSON-LD, share), `/used/new`, `/used/mine`, `/used/favorites`, `/used/contacts`, `/used/seller/[id]` (SSR), `/used/wanted`, `/used/wanted/new`, `/used/wanted/[id]`; sitemap lists `/used` and every visible listing. Providers (`/provider/*` users) use the same pages. |
| Trader portal | Sidebar «سوق المستعمل» (traders and factories): `/dashboard/used/*` (same components; share links point to the storefront). |
| Admin | `/dashboard/used-market` (tabs: بانتظار الموافقة، الإعلانات، الأقسام (add/rename/reorder/disable, safety flag)، البلاغات، مطلوب، التقييمات، البائعون الموقوفون، المؤشرات), `/dashboard/used-market/[id]` (documents, approve/reject/hide/fraud/feature/mute), settings tab «سوق المستعمل», link from «بلاغات السوق المفتوح». |

Web code: `components/used/*` and `lib/used/{api,types,asset}.ts` are the **same files** in frontend-client and frontend-trader; only
`lib/used/adapter.ts` differs (session header, routes, toasts). Mobile: `apps/*/app/used/` and `src/features/used/kit.tsx` are identical in
both apps; `src/features/used/gate.ts` differs.

## Market completeness (COMPLETE-MARKET)

| Topic | Rule |
|---|---|
| Deal confirmation | «هل اشتريت هذا الإعلان؟»: an in-app notice + push (`used-contacts`) 24 h after a reveal, and again when the seller marks the listing «مباع» (`usedDealPromptDue`, ≤ 2 asks). `POST /used/reveals/:revealId/deal {outcome: BOUGHT|NOT_YET|BOUGHT_ELSEWHERE|GAVE_UP, amount?}` (one answer per listing and buyer, `market_deals`, market `USED`). `GET /used/me/contacts` rows carry `deal` and `dealCard`; `GET /used/me/listings` rows carry `confirmedBuyers` (shown under «مباع» to the seller). Admin: the listing page lists the answers; GMV/conversion on `/dashboard/market-deals`. |
| Duplicate photos | Exact content hash: every upload already has its SHA-256 (`uploaded_assets.sha256`); a listing's hashes go to `used_listing_image_hashes`. The **same seller** reusing a photo of one of their own live listings → 409 `USED_DUPLICATE_PHOTO` («علّم الإعلان القديم مباع أو عدّله»). A photo already in **another seller's** listing → published, `duplicateFlag` + `duplicateOfId`, admin notice; admin filter «صور مكررة» and a badge linking the other listing. A perceptual (average) hash would need an image decoder (new dependency), so it is not done. |
| «بِيع بالفعل» | Report reason `ALREADY_SOLD` (listings only); the seller gets «هل بِيع إعلانك؟» asking to mark it «مباع». |
| Open-market link | Open-market requests with «أقبل قطعًا مستعملة» open a «مطلوب» ad on the customer's behalf (matching sellers are told) and show matching listings on the request page; the no-response rescue shows them too (docs/OPEN_MARKET.md). |


## ربط المتجر بالمستعمل (store link, MASTER_PLAN phase 3 item 6)

Two separate modules joined by two public read endpoints in `used-market/` (`used-store-link.service.ts`) and one pure matcher (`store-used-match.ts`, reusing the open market's Arabic tokens). Nothing is written across modules.

- **Matching rule** (listings carry no catalog id): brand check first — both brands known and different → no match; otherwise the share of the product's name tokens (name + nameAr, state words like «مستعمل/فائض/جديد» ignored) found in the listing's title/brand/model, +0.1 when brands are equal. Store → used needs ≥ 0.5, used → store ≥ 0.6; ties: newest listing / lowest price / id.
- `GET /used/alternatives?itemId=&countryCode=`: only when the product is unavailable for the caller (else `{unavailable:false, items:[]}`). Listings pass the public visibility filter (ACTIVE/RESERVED = approved; `PENDING_REVIEW` safety listings never appear), not hidden/removed/fraud, seller not muted. Card fields only (no seller).
- `GET /used/listings/:id/new-equivalent`: the best **in-stock, priced** store product for a visible listing with the customer's storefront price (via `ClientItemsService`, no supplier data) or `{item:null}`; null when the country has no store.
- Events: `store.used_alternative_clicked {itemId, listingId}`, `used.new_equivalent_clicked {listingId, itemId}` (docs/ANALYTICS.md).
- Surfaces: storefront `/items/[slug]` + `/used/[id]` (`components/used/StoreLink.tsx`), customer app `shop/item/[id]` + `used/[id]` (`src/features/used/StoreLink.tsx`). Admin: nothing needed (a natural later spot is a «بدائل ظهرت» KPI from the click events).
