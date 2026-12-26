# Feature × surface matrix (branch `feat/open-market-rfq`)

Owner rule: every feature exists on every surface where a role takes part in it. Built by reading the
routes/pages/screens and their API calls (2026-11-30, PARITY-SWEEP).

**Surfaces**: CA = customer app (`mobile/apps/customer`), BA = business app (trader / factory
modes; the provider mode moved to CA in phase 3), WS = storefront (`frontend-client`, incl. `/provider/*`), TP = trader portal (`frontend-trader`),
AD = admin (`frontend-admin`). **Roles**: C customer (incl. verified pros as buyers), T parts trader,
F cabin factory, P provider (verified technician / company), A admin.

**Cells**: ✓ present · ✚ was missing, added in this sweep · — not applicable (no role of that surface takes part).

**Shared code note** (docs/SHARED_PACKAGES.md): the used-market UI kit (WS + TP) and the analytics event names (WS, TP, AD, CA/BA) are single-source in `packages/` and copied by `scripts/sync-shared.mjs`; do not edit the generated copies, change `packages/` and run the sync. This does not change any cell above.

## Open market (السوق المفتوح)

| Feature | Roles | CA | BA | WS | TP | AD |
|---|---|---|---|---|---|---|
| Part request: photos, voice, details, country/region | C, A | ✓ `request/new` | — | ✓ `/market` | — | ✓ `/part-requests` |
| Founding traders («تاجر مؤسس»): supplier = free plan + priority dispatch + badge; factory = badge + priority among equally priced factories; auto-grant on approval up to a per-country cap (`founding.*`, off by default) | T, F, C (supplier badge), A | ✓ badge on offers | ✓ plan badge (supplier) | ✓ offer/trader badge | ✓ home badge (T, F) + plan page | ✓ `/founding-partners`, trader + factory toggles |
| Multi-line quote request («بنود أخرى») | C, T, A | ✓ | ✓ view + per-line prices | ✓ | ✓ | ✚ lines table on `/part-requests/[id]`, «البنود (N)» in the list |
| Request attachments (Excel/PDF/Word/CSV/images, `POST /market/files`, ≤ 5, 10 MB) | C, T, A | ✚ `AttachFiles` (core `pickDocuments` → `marketApi.uploadMarketFile`) | ✓ open | ✓ | ✓ | ✚ open (5-min link) |
| Offers: per-line prices + total (a single-part request is one line; legacy «options» shown as one price, deprecated) | T, C, A | ✓ compare | ✓ | ✓ | ✓ | ✓ per-line prices, coverage, discount |
| Offer file (≤ 1) | T, C, A | ✓ open | ✚ `OfferFile` in the offer form | ✓ open | ✓ | ✚ open |
| Reveal contact / WhatsApp | C | ✓ | — | ✓ | — | ✓ (who was contacted) |
| «اسأل عن السعر على واتساب» from a product, a request or the quote list: the message is written (parts, quantities, link) and the assistant answers about that product | G, C | ✓ `WhatsAppAsk` | — | ✓ `WhatsAppAsk` | — | ✓ «المحادثات»; the number in the settings |
| The chosen product comes first on its request, with all that is asked about it in one card; a guest signs in at «أرسل» and it goes out by itself | G, C | ✓ `request/new` | — | ✓ `/market?from=item` | — | — |
| Rating after reveal (24 h, integrity rules) | C, A | ✓ | — | ✓ `/market/rate/[offerId]` | — | ✓ market reviews |
| Reports (offer / trader / request / customer) | C, T, A | ✓ | ✓ | ✓ | ✓ | ✓ `/market-reports` |
| Edit / extend / repost / close / cancel | C, A | ✓ | — | ✓ | — | ✓ hide, close, re-dispatch, invite |
| Trader history and stats, decline, withdraw | T, A | — | ✓ | — | ✓ | ✓ `/market-dashboard` |
| Trader replies by signed link, no registration (`/r/<token>`: price per line, availability, «غير متوفر»; audit; limits in `market.traderLink*`) + «تاجر خفيف» (WhatsApp-only trader added by admin, claims the account later by OTP) | T, A | — (customer side unchanged) | ✓ same offer logic; `/r/<token>` is an app link (from the next build): installed + signed in → request screen in the app, else the web page | ✚ `/r/[token]` (one-screen page, no site chrome) | ✓ «open in my account» target of the link page | ✚ «تاجر خفيف» on `/traders/new`, reply channel + light badge in the list, link limits in `/market-settings` |
| Concierge: admin opens a request for a customer from a WhatsApp chat («افتح طلب» with the chat's photos / voice) or a logged phone call (source PHONE); phone-only shadow account the first OTP takes over; signed no-login tracking link `/t/<token>` sent on WhatsApp (`montra_request_tracking`); channel + campaign set by hand; `createdByAdminId` audit; cap `market.conciergeRequestsPerHour` | C, A | ✓ same sign-in (phone OTP) shows the request; `PartRequestSource` type | — admin has no mobile surface (docs/OPEN_MARKET.md «الكونسيرج»; mobile/CHANGE_REQUESTS.md) | ✚ `/t/[token]` (no chrome, explicit contact reveal, claim → phone sign-in) | — (customer side) | ✚ WhatsApp inbox media + «افتح طلب», `/concierge` call log, link TTL + cap in `/market-settings` |
| Unmet demand «الطلب اللي ما اتلبّاش»: requests closed/expired with 0 offers or 1 offer nobody contacted or bought, grouped by category + governorate + part (`market.unmetWindowDays`); «مهمة: دوّر على مورّد» → `SupplierTask` (OPEN / IN_PROGRESS / TRADER_ADDED / NONE); a trader added from a task gets the newest open matching requests (`market.supplierTaskBackfillMax`) | A | — (customer sees nothing) | — admin has no mobile surface | — | — | ✚ `/supplier-tasks` + ops-inbox `supplierTasks`, `/traders/new?taskId=` |
| «مونترا كوسيط»: admin adds an offer for a trader who quoted on WhatsApp, under the trader's name or «مونترا» (CONCIERGE, admin-only flag); cost / sell / margin stored on offer and deal (default `market.concierge.marginPercent`, editable per offer); picking a Montra offer records a BOUGHT deal with fulfilment PENDING_PICKUP → PICKED_UP → DELIVERED / CANCELLED; payment = existing wallet / transfer settings, no gateway; weekly CONCIERGE share report; switch `market.concierge.enabled` per country (default off) | C, T, A | ✓ «مونترا» card, «اطلب عبر مونترا», Montra number, no rating / report | ✓ app: same (`montra` flag on offers + reveal) | ✓ `/market/requests/[id]` same | — trader sees only the price they quoted (never sell / margin) | ✚ `/concierge-offers` (offer, deals + fulfilment, weekly report), switch + margin + number in `/market-settings` |
| Maintenance guide (docs/MAINTENANCE_GUIDE.md): 34 guides on interactive 3D models. A part opens in tabs (how it works, pieces, faults, checks, quiz), a complaint as one question at a time on the whole lift, the safety chain with a drill, the visit place by place; owners and trapped riders first where they arrive; hub with the lift as a map and one search (parts, complaints, codes); a block on every role's home. Repo content (`packages/guides`), synced to web + apps, no DB / admin | C, T | ✓ app `guides` (native text, live model in a WebView) | ✓ same screens, no request buttons; live model from the build of Dec 2026, pictures before it | ✓ `/guides` | ✓ a card on the home, to the storefront's guide | — (static content, edited in the repo) |
| Catalogue by part (docs/CATALOGUE.md): seven places of the lift, 44 shelves with 3D pictures; a place shows its parts, a part its lesson; every fault, complaint and fault code of the guide shows the parts to buy (products, or a request to the traders for what is not listed) | C | ✓ `shop`, `shop/categories`, `shop/category/[id]`, guides, `fault-codes` | — (no shop; the same shelves in interests and listings) | ✓ `/categories`, `/categories/[slug]`, guides, `/fault-codes` | — (same shelves in listings and settings) | ✓ `/dashboard/categories` |
| Choices of a shelf (docs/CATALOGUE.md «Choices of a shelf»): by size, origin and maker, worked out from the products; near products beside each product, the faults it mends, and the choices it belongs to | C | ✓ filters on `shop/category/[id]`, `shop/item/[id]` | — (no shop) | ✓ `/categories/[slug]/[choice]`, `/categories`, `/items/[slug]`, `/brands/[slug]` | — | — (follows the product's own data) |
| Concierge KPIs (item 5): first valid offer within `growth.firstOfferMinutes`, funnel contact → request → first offer → confirmed deal per channel and governorate, confirmed-deal value / average per currency, Montra margin from manual work, trader replies by link vs app + average reply time; filters period / country / governorate / category / channel; Excel export (docs/ANALYTICS.md) | A | — admin only (no customer data) | — | — | — | ✚ `/growth` (concierge cards + two funnel tables + channel filter), Excel sheets «القمع» و«الصفقات والردود», `growth.firstOfferMinutes` |
| Search Console (item 6): daily pull of pages/queries (service account, off without keys), «الصفحات اللي بتجيب عملاء» (page → requests / sign-ups / confirmed deals via SEO attribution), «كلمات عندنا فيها ظهور ومالهاش صفحة كويسة»; `seo.*` settings; docs/SEO_SEARCH_CONSOLE.md | A | — admin only | — | — | — | ✚ `/seo`, `seo.gscEnabled` / `seo.minImpressions` / `seo.poorPosition` / `seo.lowCtrPct` |
| Part identity (Stage 3): admin enters `mpn` and OEM numbers on an item; normalised search key; admin item search and the integration catalogue match use it | A | — | — | — | — | ✚ item form (new + edit), item search |
| External-system link (Montra ERP): the owner proves the marketplace account by a phone OTP, sees linked apps and can disconnect at any time | C, A | — (web-only; the app has no account-link screen yet, tracked) | — | ✚ `/profile/linked-apps` («التطبيقات المرتبطة») | — | ✚ `/integrations` (super-admin: clients, keys, scopes, deliveries, audit) |
| RFQ draft from a linked system: `DRAFT` request created by the ERP via `/integration/rfq-drafts`; the buyer reviews and presses «انشر الطلب» (`POST /market/requests/:id/publish`); drafts expire after 14 days; signed webhooks `rfq.published / offer_received / closed`, `deal.confirmed` | C, A | — (opens on the web via `publishUrl`; app screen tracked) | — | ✚ draft state + «انشر الطلب» on `/market/requests/[id]`, «مسودة» badge | — | ✓ `DRAFT` status label in `/part-requests`; deliveries + retry on `/integrations` |
| Market settings (categories, export countries) | T, A | — | ✓ `trader/market-settings` | — | ✓ `/dashboard/market/settings` | ✓ trader page |
| Deal confirmation «هل اشتريت؟ ممّن؟ وبكم؟» (push + card; «صفقة مؤكدة» history/badge; GMV) | C, T, A | ✓ `DealCard` | ✓ inbox «صفقة مؤكدة», stats | ✓ `DealCard` | ✓ inbox, stats | ✓ `/market-deals`, KPIs on `/market-dashboard`, request page, reviews badge |
| No-response rescue (admin alert → invite; customer alternatives) | C, A | ✓ `Alternatives` | — | ✓ `Alternatives` | — | ✓ alert → `/part-requests/[id]?invite=1` |
| Store link (request → «متوفرة في المتجر بسعر X»; item → quote-only «اطلب عروض أسعار لهذه القطعة» / priced «قارن بأسعار تجار آخرين») | C | ✓ `Alternatives`, `QuoteFromTradersButton` | — | ✓ `Alternatives`, `AskTradersLink` | — | — |
| «أقبل قطعًا مستعملة» (used sellers told; matching listings on the request) | C, A | ✓ | — | ✓ | — | ✓ request tag |
| Trader profit switch `market.phase` (usage meter, upsell, subscription) | T, A | — | ✓ `trader/market-plan`, `UsageMeter` | — | ✓ `/dashboard/market/plan`, `UsageMeter` | ✓ `/market-settings`, trader page plan/exempt |
| Price intelligence (+ «السعر قريب من متوسط السوق» hint) | C, A | ✓ offer badge | — | ✓ offer badge | — | ✓ `/market-prices` (drill-down, CSV) |
| Pilot scope + waitlist (`docs/PILOT.md`): closed sections hidden, out-of-area refusal → waitlist card | C, T, F, A | ✚ `WaitlistCard` on the part request and «اطلب فني» (`features/pilot`); the technician intro states no Montra fee and no install/repair | — (no request form on the trader/factory side; sections follow the pilot) | ✓ `WaitlistCard` | ✚ closed sections leave the sidebar and their pages show the «not for your role» note (`lib/pilot.ts`, `lib/use-pilot.ts`) | ✓ `/dashboard/pilot` |
| Money in the entity's currency (store prices, shipping estimate, cabin deposits, wallet, portal money) | C, T, F, A | — (apps format with the entity currency) | — | ✚ `useStoreCurrency` (cart, checkout, product card/page); wallet page uses the wallet's currency | ✚ `usePortalCurrency` → `<Money />`, `formatCurrency`, cabin price units | ✓ per-country settings |

## Accounts and trust

| Feature | Roles | CA | BA | WS | TP | AD |
|---|---|---|---|---|---|---|
| Pro verification (technician / company documents; one `VerifyCard` on home, account and provider area until it is approved, then the page shows the status and the form opens on request) | C, A | ✓ `settings/verification` | — (the provider area in CA needs it first) | ✓ `/profile/verification` | — | ✓ `/verifications` |
| Trust profile (ratings per market, verifications, confirmed deals, upheld reports; `docs/TRUST_PROFILE.md`) | C, T, F, P, A | ✅ `TrustCard` on `/technicians/[id]` and `/used/seller/[id]` (offer card keeps its own rating + confirmed-deals badge) | ✅ «ملف الثقة» `/account/trust` (own, `/trust/me`) from More; cards on `/used/seller/[id]` | ✚ `TrustCard` on `/technicians/[id]`, `/used/seller/[id]` | ✚ `/dashboard/trust` (own), card on used seller page | ✚ section on `/users/[id]` |
| Account deletion | C, T, F, P | ✓ | ✓ `account/delete` | ✓ `/account/delete` | ✓ settings card | — |
| Partner applications / join | T, F, A | — | ✓ `(auth)/join` | ✓ `/join` | ✓ login link | ✓ `/partner-applications` |
| Admin operations inbox («تحتاج إجراء»: receipts, verification, join applications, reports, safety review; count + oldest wait) — `docs/OPS_INBOX.md` | A | — | — | — | — | ✓ home `/dashboard` |
| Business account: one inbox (part orders, open-market requests, cabin orders, supply tenders; status + type filter, paging) — `GET /business/inbox`, docs/BUSINESS_ACCOUNT.md | T, F | — | ✚ `inbox` (More) | — | ✚ `/dashboard/inbox` | — |
| Business account: capability set (supplier and/or cabin factory on one account) | T, F, A | — | ✚ inbox shows the sources the account has | — | ✚ inbox shows the sources the account has | ✚ capabilities on the trader page |
| Team «الفريق»: OWNER / SALES / ACCOUNTS, invite by phone, change role, remove | T, F, A | — | ✚ `team` (More); ⏳ member sign-in modes (a delegated member still lands on `unsupported`) | — | ✚ `/dashboard/team` (owner; the portal signs in by e-mail) | ✚ members list on the trader page (read-only) |
| Notifications inbox | all | ✓ | ✓ | ✚ `/notifications` (header menu + drawer; rows open the page via `lib/notification-links.ts`) | ✓ | ✓ |
| Push → screen routing | C, T, F, P | ✓ | ✓ (+ ✚ trader-portal links `/dashboard/tenders[/id]`, `/dashboard/used[/id]` in `+native-intent`) | — (in-page alerts) | — | — |
| Error monitoring (Sentry-compatible) | — | ✓ | ✓ | ✓ | ✓ | ✓ |

## Store

| Feature | Roles | CA | BA | WS | TP | AD |
|---|---|---|---|---|---|---|
| Pro price + «سعر الفنيين/الشركات» badge (lists, item, cart, checkout) | C, A | ✓ | — | ✓ | — | ✓ settings tab «أسعار الفنيين والشركات» |
| Store availability (store countries) | C, A | ✓ | — | ✓ | — | ✓ `/countries` |
| Favorites | C | ✓ (+ ✚ Account row) | — | ✓ | — | — |
| Cart share link | C | ✓ | — | ✓ `/cart/share/[token]` | — | — |
| Lift price calculator: the building is drawn and changed by hand, the price follows (docs/LIFT_PRICES.md) | C, A | ✓ `project/calculator` | — | ✓ `/elevator-price-calculator`, `/elevator-price/*` | — | ✓ `/lift-prices` «أسعار المصاعد» |
| Projects gallery | C, A | ✓ | — | ✓ `/projects-gallery` | — | ✓ `/completed-projects` |
| Order reviews (Montra rating, no supplier identity) | C, A | ✓ | — | ✓ | — | ✓ `/reviews` |
| Bulk pricing | T | — | ✓ `trader/products/bulk` | — | ✓ `listings/quick-edit` | — |
| Add many catalog items at once, by category, and price them | T | — | ✓ `trader/products/bulk` («أضف من كتالوج مونترا»; a new shop lands there) | — | ✓ `listings/quick-edit` | — |
| Store coverage (governorates) | T, A | — | ✓ `trader/coverage` | — | ✓ settings | ✓ |

## Services («اطلب فني», providers)

| Feature | Roles | CA | BA | WS | TP | AD |
|---|---|---|---|---|---|---|
| Directory + profile + contact + rating + report | C, A | ✓ | — | ✓ `/technicians` | — | ✓ `/providers` |
| Post a job, compare offers, reveal, rate | C | ✓ | — | ✓ | — | ✓ `/providers/jobs` |
| «فني فوري» (INSTANT dispatch, off by default via `services.dispatchMode`): nearest-first waves, first-accept-wins, stepper → report → direct payment confirm → rate; technician pending card + job + report; admin board + cancel/re-dispatch | C, P, A | ✓ job stepper (`/technicians/jobs/[id]`), address on request, `/provider/instant/[id]` + report | — | ✓ same screens | — | ✓ `/dashboard/providers/instant`, dispatch section on `/providers/settings` |
| «فني فوري» PR2: commission (`services.jobCommissionEnabled`, off by default), settlement after the dispute window (exactly-once, `JOB_COMMISSION` invoice), customer/technician disputes + admin resolve, dues limit, technician earnings | C, P, A | ✓ dispute box on the job stepper; technician `/provider/earnings`, money block + dues banner on `/provider/instant/[id]` | — | ✓ same (`/provider/earnings`) | — | ✓ settlements + disputes tabs, resolve on the job page, commission settings, ops inbox `instantJobDisputes` |
| «فني فوري» PR3: pay through Montra (`services.jobPayment`, off by default): wallet or bank receipt, payout to the technician wallet after the window, refund on disputes | C, P, A, F | ✓ pay step on the job stepper (wallet / bank + receipt); technician earnings «مدفوع لمونترا» | — | ✓ same | — | ✓ «المدفوعات» receipt queue, REFUND on disputes, payment mode on the board, `jobPayment` in settings |
| Provider inbox, offer, decline, report | P | ✓ «عملي على مونترا» (`/provider`; unverified → `VerifyCard`) | — (moved; `unsupported` points to CA) | ✓ `/provider` | — | ✓ |
| Provider profile, reviews, maintenance contracts | P | ✓ `/provider/profile`, `/reviews`, `/contracts` | — | ✓ | — | ✓ |
| Subscription (wallet / receipt) | P, A | ✓ `/provider/subscription` | — | ✓ | — | ✓ `/providers/subscriptions` |
| Categories, phase settings, KPIs, reports | A | — | — | — | — | ✓ |

## Tenders (المناقصات)

| Feature | Roles | CA | BA | WS | TP | AD |
|---|---|---|---|---|---|---|
| Create (draft) → pay creation fee → publish | C, A | ✓ | — | ✓ | — | ✓ receipts `/tenders/payments` |
| Edit a draft / unpaid tender (`PATCH /tenders/:id`, `canEdit`) | C | ✚ `tender/new?edit=` + button | — | ✚ `/tenders/new?edit=` + button | — | — |
| «Services wanted» = admin service categories (+ SUPPLY, OTHER) | C, P, T, A | ✚ grouped chips | ✚ filter + bid breakdown labels | ✚ grouped picker / filter | ✚ | ✚ labels, breakdown |
| Close early, compare sealed bids, award, rate, cancel | C | ✓ | — | ✓ | — | ✓ hide / cancel |
| Bidder: teaser, join (entry fee), file, sealed bid, results — companies | P | ✓ `/provider/tenders` | — (moved) | ✓ `/provider/tenders` | — | ✓ participants |
| Bidder — parts traders (SUPPLY tenders) | T | — | ✓ trader More | — | ✚ `/dashboard/tenders`, `/dashboard/tenders/[id]` (sidebar «المناقصات») | ✓ |

## BOM tool and used market

| Feature | Roles | CA | BA | WS | TP | AD |
|---|---|---|---|---|---|---|
| Free BOM tool → edit → Excel → «حوّلها لمناقصة» | C, A | ✓ Projects tab | — | ✓ `/projects/tool` (✚ header «الخدمات», drawer, footer, home card) | — | ✓ `/bom-patterns` |
| Used market (browse, post, mine, saved, contacts, seller, «مطلوب») | C, T, F, P, A | ✓ Account «المزيد» | ✓ More (every mode) | ✓ `/used` (✚ header menu / drawer «إعلاناتي»; provider nav ✓) | ✓ sidebar | ✓ `/used-market` |
| Used deal confirmation «هل اشتريت هذا الإعلان؟» + seller «مباع» (confirmed buyers) | C, T, F, P, A | ✓ contacts / mine | ✓ contacts / mine | ✓ `/used/contacts`, `/used/mine` | ✓ same components | ✓ listing page, `/market-deals` |
| Store ↔ used link: «بدائل مستعملة» on an unavailable product, «متوفر جديد في المتجر» on a listing | C, A | ✓ `shop/item/[id]`, `used/[id]` | — | ✓ `/items/[slug]`, `/used/[id]` | — | — (no screen needed) |
| Used duplicate photos (block own, flag others) and report reason «بِيع بالفعل» | C, T, F, P, A | ✓ error + reason | ✓ | ✓ | ✓ | ✓ «صور مكررة» filter, listing badge |

## Money paths (Stage 2: supplier pays Montra, opening the switches)

| Feature | Roles | CA | BA | WS | TP | AD |
|---|---|---|---|---|---|---|
| «فواتير مونترا»: see, pay by wallet or receipt, cancel an unpaid featuring request (docs/MONEY.md §3) | T, F, P, C (seller), A | ⏳ follow-up (API ready: `/me/platform-charges`) | ⏳ follow-up (the business app shows the portal link only) | ✚ `/account/charges` (provider nav + notices) | ✚ `/dashboard/charges` (sidebar «فواتير مونترا», owner only) | ✚ `/platform-charges` (receipts queue, confirm / reject / waive, receivable summary) |
| Paid featuring of a used listing (switch `usedMarket.featuredEnabled`) | C (seller), T, F, P, A | ⏳ follow-up | ⏳ follow-up | ✚ «ميّز إعلاناتك» on `/account/charges` | ✚ «ميّز إعلاناتك» on `/dashboard/charges` | ✓ manual feature stays on the listing page |
| Maintenance-contract commission, monthly invoice to the provider (switch `providers.contractBilling`) | P, A | ⏳ follow-up (notice + invoice via `/me/platform-charges`) | — | ✚ `/account/charges` | — | ✚ `/platform-charges` («إصدار فواتير العقود الآن») |
| Featured-placement receipts in the ops inbox | A | — | — | — | ✓ trader pays on `/dashboard/market/featured` | ✚ inbox «إيصالات الظهور المميز للتجار» |
| «جاهزية الربح»: date, gates, recommended order, typed confirmation to open early (docs/MONEY.md §4) | A | — | — | — | — | ✚ `/monetization`; the unified «الإعدادات» screen asks for the same confirmation |
| Deal-signal split: self-reported / corroborated / inferred (audit B-4) | A | — | — | — | — | ✚ card on `/growth` |

## Entry points (reorg phase 3)

| Feature | Roles | CA | BA | WS | TP | AD |
|---|---|---|---|---|---|---|
| «محتاج إيه؟» (two questions → quote request / «اطلب فني» / tender; docs/WHAT_DO_YOU_NEED.md) | C | ✚ `/need` from a Home-tab row (no bottom-tab slot yet: phase 3b) | — | ✚ `/need`: home banner, header nav, mobile drawer | — | ✓ funnel «مدخل محتاج إيه؟» on `/dashboard/metrics` |

## Removed systems (reorg phase 1, data archived — docs/ARCHIVE.md)

No surface keeps these; old app builds get 410 for one release.

| System | Was on | Now |
|---|---|---|
| Montra-managed project awarding (offers → Montra quotation → project orders) | CA, BA, WS, TP, AD | Free BOM tool only (row above); 410 `PROJECT_AWARDING_RETIRED` |
| Manual quote requests (Montra prices the cart) | CA, WS, AD | Unpriced items → open market (`/quote-requests/to-market`); 410 `QUOTE_REQUESTS_RETIRED` |
| Per-item supplier assignment (`order_assignments`, `/supplier/orders`) | backend only | Sub-orders only |
| Pricing rules, card gateway (Paymob) rows | backend only | Archived tables |
| «مونترا ERP» page | WS | Removed (header, drawer, footer, sitemap, maintenance page) |

## Counts

40 features × 5 surfaces = 200 cells: **118 present** (✓; 6 of them got a new entry point ✚ in this sweep),
**15 added** (✚), **67 not applicable**, **0 left missing**. Open items that are not surface gaps: the phase 3
booking payment (services) and Meta template approvals (SERVICES.md, OPEN_MARKET.md).


## Motion honesty + calculator (ux/anim)
- Sample/demo scenes (mobile `Stage`) now carry a «مثال توضيحي» chip; the fake «طلب جديد» inbox scene and the sealed-bid sample-price scene were removed from the real business inbox and tender screens.
- Real arrivals: business inbox rows that polling brings after first load slide in with a «طلب جديد» pill + highlight tied to that row (`Arrive pill`). No haptics lib in the repo, so none.
- Price calculator, site and app: the roof of the drawn building is pulled for the floors, the car rides to the floor pressed, doors and machine change on it, the price counts to its new value and says how far it moved (reduced-motion safe).

## Managed market (السوق المُدار — mode, anonymous offers, real-time chat, number blocking)

Setting `market.mode` per country (`OPEN` default / `MANAGED`), no deploy. Details: docs/OPEN_MARKET.md «Market modes and the managed chat».

| Feature | Roles | CA | BA | WS | TP | AD |
|---|---|---|---|---|---|---|
| Mode switch per country, state badge, counts of open/managed requests, chat on/off, mask threshold, messages per minute | A | — | — | — | — | ✓ `/market-settings` «وضع السوق» |
| Anonymous offers «تاجر #N» + «موثّق», no contact reveal (409 `MANAGED_NO_CONTACT`) | C, T | ✓ `request/[id]` `ManagedOffers` | ✓ request screen shows «طلب مُدار» (customer = «العميل») | ✓ `/market/requests/[id]` | ✓ `/dashboard/market/[id]` banner | ✓ read-only conversations show the label |
| Real-time chat (socket.io + REST fallback, read receipts, unread badges, photos) | C, T | ✓ `chat/index`, `chat/[id]` | ✓ `trader/chat/index`, `trader/chat/[id]` | ✓ `/market/chat`, `/market/chat/[threadId]` | ✓ `/dashboard/market/chat[/threadId]` | ✓ read-only `/market-chat` (threads, messages incl. raw text) |
| Push + in-app notification for an offline recipient (`screen: market-chat`) | C, T | ✓ | ✓ | ✓ notification link | ✓ notification link | — |
| Number / link blocking (`[محجوب]`), attempts recorded, flagged users | C, T, A | ✓ masked text + note | ✓ | ✓ | ✓ | ✓ «محاولات تبادل الأرقام» |
| Invoice in the chat (lines, delivery fee, terms, validity; revisions supersede until paid) | T | — | ✓ composer in `trader/chat/[id]` | — | ✓ composer in `/dashboard/market/chat/[id]` | — |
| Pay the invoice through Montra (wallet or transfer receipt), confirm receipt, dispute | C | ✓ `chat/[id]` `InvoiceCard` | — | ✓ `/market/chat/[id]` `InvoiceCard` | — | — |
| Ship (note) and read «بانتظار تأكيد مونترا» until Montra confirms | T | — | ✓ | — | ✓ | — |
| Montra confirms / rejects the payment, decides disputes (release / refund / partial), held and settled lists | A, F | — | — | — | — | ✓ `/market-payments` |
| Commission switch `market.managed.commissionPercent` + `openMarket` channel preset | A | — | — | — | — | ✓ `/monetization`, `/market-settings` |

