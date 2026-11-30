# Feature × surface matrix (branch `feat/open-market-rfq`)

Owner rule: every feature exists on every surface where a role takes part in it. Built by reading the
routes/pages/screens and their API calls (2026-11-30, PARITY-SWEEP).

**Surfaces**: CA = customer app (`mobile/apps/customer`), BA = business app (trader / factory / provider
modes), WS = storefront (`frontend-client`, incl. `/provider/*`), TP = trader portal (`frontend-trader`),
AD = admin (`frontend-admin`). **Roles**: C customer (incl. verified pros as buyers), T parts trader,
F cabin factory, P provider (verified technician / company), A admin.

**Cells**: ✓ present · ✚ was missing, added in this sweep · — not applicable (no role of that surface takes part).

## Open market (السوق المفتوح)

| Feature | Roles | CA | BA | WS | TP | AD |
|---|---|---|---|---|---|---|
| Part request: photos, voice, details, country/region | C, A | ✓ `request/new` | — | ✓ `/market` | — | ✓ `/part-requests` |
| Multi-line quote request («بنود أخرى») | C, T, A | ✓ | ✓ view + per-line prices | ✓ | ✓ | ✚ lines table on `/part-requests/[id]`, «البنود (N)» in the list |
| Request attachments (Excel/PDF/Word/CSV/images, `POST /market/files`, ≤ 5, 10 MB) | C, T, A | ✚ `AttachFiles` (core `pickDocuments` → `marketApi.uploadMarketFile`) | ✓ open | ✓ | ✓ | ✚ open (5-min link) |
| Offers: several prices (single-line) / per-line prices + total | T, C, A | ✓ compare | ✓ | ✓ | ✓ | ✚ per-line prices, coverage, discount |
| Offer file (≤ 1) | T, C, A | ✓ open | ✚ `OfferFile` in the offer form | ✓ open | ✓ | ✚ open |
| Reveal contact / WhatsApp | C | ✓ | — | ✓ | — | ✓ (who was contacted) |
| Rating after reveal (24 h, integrity rules) | C, A | ✓ | — | ✓ `/market/rate/[offerId]` | — | ✓ market reviews |
| Reports (offer / trader / request / customer) | C, T, A | ✓ | ✓ | ✓ | ✓ | ✓ `/market-reports` |
| Edit / extend / repost / close / cancel | C, A | ✓ | — | ✓ | — | ✓ hide, close, re-dispatch, invite |
| Trader history and stats, decline, withdraw | T, A | — | ✓ | — | ✓ | ✓ `/market-dashboard` |
| Market settings (categories, export countries) | T, A | — | ✓ `trader/market-settings` | — | ✓ `/dashboard/market/settings` | ✓ trader page |

## Accounts and trust

| Feature | Roles | CA | BA | WS | TP | AD |
|---|---|---|---|---|---|---|
| Pro verification (technician / company documents) | C, A | ✓ `settings/verification` | — (provider mode needs it first; `unsupported` sends to the customer app) | ✓ `/profile/verification` | — | ✓ `/verifications` |
| Account deletion | C, T, F, P | ✓ | ✓ `account/delete` | ✓ `/account/delete` | ✓ settings card | — |
| Partner applications / join | T, F, A | — | ✓ `(auth)/join` | ✓ `/join` | ✓ login link | ✓ `/partner-applications` |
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
| Price calculator | C, A | ✓ | — | ✓ | — | ✓ settings tab |
| Projects gallery | C, A | ✓ | — | ✓ `/projects-gallery` | — | ✓ `/completed-projects` |
| Order reviews (Montra rating, no supplier identity) | C, A | ✓ | — | ✓ | — | ✓ `/reviews` |
| Bulk pricing | T | — | ✓ `trader/products/bulk` | — | ✓ `listings/quick-edit` | — |
| Store coverage (governorates) | T, A | — | ✓ `trader/coverage` | — | ✓ settings | ✓ |

## Services («اطلب فني», providers)

| Feature | Roles | CA | BA | WS | TP | AD |
|---|---|---|---|---|---|---|
| Directory + profile + contact + rating + report | C, A | ✓ | — | ✓ `/technicians` | — | ✓ `/providers` |
| Post a job, compare offers, reveal, rate | C | ✓ | — | ✓ | — | ✓ `/providers/jobs` |
| Provider inbox, offer, decline, report | P | — | ✓ «خدمات» | ✓ `/provider` | — | ✓ |
| Provider profile, reviews | P | — | ✓ | ✓ | — | ✓ |
| Subscription (wallet / receipt) | P, A | — | ✓ | ✓ | — | ✓ `/providers/subscriptions` |
| Categories, phase settings, KPIs, reports | A | — | — | — | — | ✓ |

## Tenders (المناقصات)

| Feature | Roles | CA | BA | WS | TP | AD |
|---|---|---|---|---|---|---|
| Create (draft) → pay creation fee → publish | C, A | ✓ | — | ✓ | — | ✓ receipts `/tenders/payments` |
| Edit a draft / unpaid tender (`PATCH /tenders/:id`, `canEdit`) | C | ✚ `tender/new?edit=` + button | — | ✚ `/tenders/new?edit=` + button | — | — |
| «Services wanted» = admin service categories (+ SUPPLY, OTHER) | C, P, T, A | ✚ grouped chips | ✚ filter + bid breakdown labels | ✚ grouped picker / filter | ✚ | ✚ labels, breakdown |
| Close early, compare sealed bids, award, rate, cancel | C | ✓ | — | ✓ | — | ✓ hide / cancel |
| Bidder: teaser, join (entry fee), file, sealed bid, results — companies | P | — | ✓ «خدمات» More | ✓ `/provider/tenders` | — | ✓ participants |
| Bidder — parts traders (SUPPLY tenders) | T | — | ✓ trader More | — | ✚ `/dashboard/tenders`, `/dashboard/tenders/[id]` (sidebar «المناقصات») | ✓ |

## BOM tool and used market

| Feature | Roles | CA | BA | WS | TP | AD |
|---|---|---|---|---|---|---|
| Free BOM tool → edit → Excel → «حوّلها لمناقصة» | C, A | ✓ Projects tab | — | ✓ `/projects/tool` (✚ header «الخدمات», drawer, footer, home card) | — | ✓ `/bom-patterns` |
| Used market (browse, post, mine, saved, contacts, seller, «مطلوب») | C, T, F, P, A | ✓ Account «المزيد» | ✓ More (every mode) | ✓ `/used` (✚ header menu / drawer «إعلاناتي»; provider nav ✓) | ✓ sidebar | ✓ `/used-market` |

## Counts

40 features × 5 surfaces = 200 cells: **118 present** (✓; 6 of them got a new entry point ✚ in this sweep),
**15 added** (✚), **67 not applicable**, **0 left missing**. Open items that are not surface gaps: the phase 3
booking payment (services) and Meta template approvals (SERVICES.md, OPEN_MARKET.md).
