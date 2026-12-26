# Montra mobile — agent contract

This file is the contract between the foundation and the feature agents that build screens in parallel.
**Edit only files you own.** Everything else is read-only for you; ask for changes in
[`CHANGE_REQUESTS.md`](./CHANGE_REQUESTS.md) (append a section with your agent name). Never edit outside `mobile/`.

## 1. Ownership

Paths are relative to `mobile/`. "Folder" means you may add, edit and delete any file inside it.
Each stub file starts with `OWNER: agent "<name>"` — that header is authoritative if this table and a file disagree.

### Foundation (read-only for every feature agent)

- `packages/core/**` **except** the four API stubs listed below
- `apps/*/app/_layout.tsx`, `apps/*/app/(tabs)/_layout.tsx`, `apps/business/app/(trader)/_layout.tsx`, `apps/business/app/(factory)/_layout.tsx`, `apps/*/app/(auth)/_layout.tsx`
- `apps/*/app/+not-found.tsx`, `apps/business/app/index.tsx`, `apps/business/app/unsupported.tsx`
- `apps/*/src/lib/**`, `apps/customer/src/components/SignInPrompt.tsx`
- `apps/*/i18n/index.ts`, `apps/*/i18n/{ar,en}/nav.ts`
- `apps/*/package.json`, `app.config.ts`, `eas.json`, `babel.config.js`, `metro.config.js`, `tsconfig.json`, `locales/*.json`
- root files: `package.json`, `tsconfig.base.json`, `scripts/**`, `README.md`, `AGENTS.md`

### Agent `customer-market` (customer app)

| Area | Files |
| --- | --- |
| Home tab (camera-first «اطلب قطعة») | `apps/customer/app/(tabs)/index.tsx` |
| Requests tab | `apps/customer/app/(tabs)/requests.tsx` |
| Account tab | `apps/customer/app/(tabs)/account.tsx` |
| Request flow, detail, offers, contact, rating | folder `apps/customer/app/request/` (`new.tsx`, `[id].tsx`, `offer/[offerId].tsx`) |
| Verification, language, country, profile | folder `apps/customer/app/settings/` |
| Notifications inbox | `apps/customer/app/notifications.tsx` |
| Sign-in polish | `apps/customer/app/(auth)/sign-in.tsx` (keep using `PhoneOtpForm` + `finishSignIn`) |
| Components / logic | folders `apps/customer/src/features/home/`, `…/market/`, `…/account/` |
| i18n | `apps/customer/i18n/{ar,en}/home.ts`, `market.ts`, `account.ts` |

Uses `marketApi` (customer half), `verificationApi`, `notificationsApi`, `geoApi`, `media.ts` helpers.

### Agent `customer-store` (customer app)

| Area | Files |
| --- | --- |
| Store tab | `apps/customer/app/(tabs)/store.tsx` |
| Catalog, search, item, brands, cart, checkout, orders, returns, wallet, loyalty | folder `apps/customer/app/shop/` |
| Components / logic | folder `apps/customer/src/features/store/` |
| API | `packages/core/src/api/store.ts` (exported as `storeApi`) |
| i18n | `apps/customer/i18n/{ar,en}/store.ts` |

### Agent `customer-projects` (customer app)

| Area | Files |
| --- | --- |
| Projects tab | `apps/customer/app/(tabs)/projects.tsx` |
| Projects (free BOM tool), Cabin Studio, cabin orders, services, assistant | folder `apps/customer/app/project/` |
| Components / logic | folder `apps/customer/src/features/projects/` |
| API | `packages/core/src/api/projects.ts` (exported as `projectsApi`) |
| i18n | `apps/customer/i18n/{ar,en}/projects.ts` |

Cabin Studio is a `react-native-webview` (already a dependency of the customer app) on
`${config.webUrl}/studio` (see `frontend-client/app/studio`, `app/design-cabin`). Pick and **document in the
screen's header comment** how the session is handed over (e.g. inject the token with
`injectedJavaScriptBeforeContentLoaded` into a page that accepts it, or a one-time URL fragment `#t=` that the
page reads and clears). Never put the token in a query string (it would land in server logs). If the web app
needs a change to accept it, write a change request.

### Agent `business-trader` (business app, trader mode)

| Area | Files |
| --- | --- |
| Tab: products; full lists: quote requests, shop orders | `apps/business/app/(trader)/products.tsx`, `apps/business/app/trader/market.tsx`, `trader/orders/index.tsx` |
| Request + offer, market settings, orders, sub-orders, products, item requests, returns | folder `apps/business/app/trader/` |
| Components / logic | folder `apps/business/src/features/trader/` |
| API | `packages/core/src/api/trader.ts` (exported as `traderApi`); open-market trader calls already exist in `marketApi` |
| i18n | `apps/business/i18n/{ar,en}/trader.ts` |

### Agent `business-factory-shared` (business app, factory mode + shared screens)

| Area | Files |
| --- | --- |
| Factory tab: catalog; full list: cabin orders | `apps/business/app/(factory)/catalog.tsx`, `apps/business/app/factory/cabin-orders/index.tsx` |
| Finance «الفلوس» + Account «حسابي» (shared by both modes) | `apps/business/src/features/shared/FinanceScreen.tsx`, `AccountScreen.tsx`; the one-line re-exports `app/(trader)/finance.tsx`, `account.tsx`, `app/(factory)/finance.tsx`, `account.tsx` |
| Factory details | folder `apps/business/app/factory/` |
| Notifications, support, settings, settlements | folder `apps/business/app/account/` |
| Sign-in polish | `apps/business/app/(auth)/sign-in.tsx` |
| Components / logic | folders `apps/business/src/features/factory/`, `…/shared/` |
| API | `packages/core/src/api/cabin.ts` (exported as `cabinApi`; also put finance/balance calls here) |
| i18n | `apps/business/i18n/{ar,en}/factory.ts`, `shared.ts` |

### Agent `ACCOUNT` (account deletion, legal links, join, store config)

| Area | Files |
| --- | --- |
| Account deletion (shared flow) | `packages/core/src/auth/DeleteAccountForm.tsx`, deletion/proof calls in `packages/core/src/api/auth.ts`, `common.deleteAccount.*` / `common.legal.*` |
| Customer | `apps/customer/app/settings/delete-account.tsx` (entry row at the bottom of the Account tab) |
| Business | `apps/business/app/account/delete.tsx`, `apps/business/app/(auth)/join.tsx` («انضم كتاجر»), folder `apps/business/src/features/account/`, `shared.join.*` / `shared.legal.*` |
| Store config | `apps/*/app.config.ts` (privacy manifest, encryption, permissions), `apps/*/assets/README.md` |

### Agent `TENDERS` (both apps)

| Area | Files |
| --- | --- |
| Customer: my tenders, create, manage/compare/award/rate | folder `apps/customer/app/tender/`, `apps/customer/src/features/tenders/` |
| Business: bidders (browse, join, sealed bid) | folder `apps/business/app/tenders/`, `apps/business/src/features/tenders/` |
| API / files | `packages/core/src/api/tenders.ts` (`tendersApi`), `packages/core/src/media/documents.ts` (`pickDocuments`, `uploadDocument`: any-format attachments, reusable by other screens) |
| i18n | `apps/*/i18n/{ar,en}/tenders.ts` |

### Agent `PROVIDERS` (both apps: technicians directory, «اطلب فني», business «خدمات» mode)

| Area | Files |
| --- | --- |
| Customer: directory, provider profile, request a technician, my jobs + offers/contact/rating | folder `apps/customer/app/technicians/`, `apps/customer/src/features/services/` |
| Customer «حسابي كمقدّم خدمة» (moved from the business «خدمات» mode in phase 3): verified technicians/companies, or the verification flow for the rest | folder `apps/customer/app/provider/` (home `index`, `profile`, `edit`, `reviews`, `subscription`, `job/[id]`, `contracts`, `contract/*`, `tenders/*`), folder `apps/customer/src/features/provider/`; entry row in the Account tab |
| Business app: no provider mode any more | `isServiceProvider` stays in `packages/core/src/auth/roles.ts` (User `proVerifiedAt`, `serviceProviderId`); verified providers signing in to the business app land on `app/unsupported.tsx` («moved» message + `montra://provider`) |
| API | `packages/core/src/api/services.ts` (`servicesApi`) |
| i18n | `apps/customer/i18n/{ar,en}/services.ts`, `provider.ts`, `bids.ts` (company bidding screens) |

### Agent `USED-MARKET` (both apps: سوق المستعمل)

| Area | Files |
| --- | --- |
| Browse, listing, post/edit, mine, saved, contacts, seller page, «مطلوب» | folder `apps/*/app/used/` (same screens in both apps), `apps/*/src/features/used/` (`kit.tsx` identical; `gate.ts` differs: customer asks guests to sign in) |
| Entries (small edits) | customer Account tab «المزيد» row; business «منتجاتي» chips (trader) / catalog row (factory) |
| API | `packages/core/src/api/used.ts` (`usedApi`) |
| i18n | `apps/*/i18n/{ar,en}/used.ts` |

## 2. Routes (expo-router)

Customer (`apps/customer/app`): guests can browse everything.

```
(tabs)/index | requests | store | projects | account      tabs (root Stack hides header for the group); Account carries the unread badge
(auth)/sign-in                                            modal; params: returnTo, from (set by requireAuth); rules in src/lib/authRoutes.ts
request/new  request/[id]?rate=<offerId>  request/offer/[offerId]?requestId=     request/new attaches files (AttachFiles → marketApi.uploadMarketFile)
request/batch/[batchId]   v11 batch quote request (several parts sent together from the cart's «اطلب عروض أسعار» section via shop/quote)
notifications   settings/{verification,language,country,profile,delete-account}
shop/{search,brands,categories,cart,checkout,quote,wallet,loyalty}  shop/category/[id] (id or slug)  shop/item/[id] (id or slug)  shop/brand/[id]   categories follow the lift: docs/CATALOGUE.md
shop/orders/{index,[id]}  shop/returns/{index,new,[id]}
project/new  project/list  project/tool  project/[id]  project/studio
                     project/[id] = free BOM tool (edit, Excel export, «حوّلها لمناقصة» → /tender/new?fromProject=<id>,
                     or ?fromDraft=<token> from src/features/projects/project/tenderHandoff.ts); awarding/quotes archived (docs/ARCHIVE.md)
project/cabin-orders/{index,[id]}  project/services/{index,new,[id]}  project/maintenance/[id]  project/assistant
project/calculator  project/gallery/{index,[id]}           price calculator; projects gallery (completed projects)
shop/favorites  shop/cart-share/[token]                    saved items; import a ready cart link
tender  tender/new?fromProject=|fromDraft=|edit=  tender/[id]  TENDERS: my tenders, create (BOM hand-over), edit a draft, pay/compare/award/rate
                     services wanted = service category slugs (servicesApi.categories) + SUPPLY/OTHER: kit ServicePicker / useServiceLabel
provider  provider/{profile,edit,works,reviews,subscription,contracts,tenders,tenders/[id]}  provider/job/[id]  provider/contract/{new,[id]}   PROVIDERS «حسابي كمقدّم خدمة» (Account tab row; unverified → status + `/settings/verification`)
technicians  technicians/[id]?rate=1  technicians/request  technicians/jobs  technicians/jobs/[id]?rate=<offerId>   PROVIDERS: directory, profile, «اطلب فني», my jobs
support  support/new  support/[id]   support tickets (GET/POST /support/tickets; Account tab + Inbox rows; WhatsApp kept)
used  used/[id]  used/new?id=  used/mine  used/favorites  used/contacts  used/seller/[id]  used/wanted  used/wanted/new  used/wanted/[id]   USED-MARKET (also in the business app)
guides  guides/[slug]   GUIDES «دليل الصيانة» (static content from packages/guides via scripts/sync-shared.mjs; HomeGuide block on every Home + Account «تعلّم» row)
fault-codes?q=  fault-codes/[brand]/[model]/[code]   FAULT CODES «أكواد الأعطال»: shared screens in packages/core/src/faults (docs/FAULT_CODES.md; also in the business app)
+native-intent       rewrites storefront app links: /items/<slug> → /shop/item/<slug>, /market/requests[/<id>] → /requests | /request/<id>,
                     /market/rate/<offerId> → /request/offer/<offerId>, /cart/share/<token> → /shop/cart-share/<token>, /categories[/<slug>[/<choice>]] → /shop/categories | /shop/category/<slug>[?facet=<choice>]
```

Business (`apps/business/app`): `index.tsx` routes by role — TRADER → `/(trader)/inbox`,
CABIN_MANUFACTURER → `/(factory)/inbox`, anything else (incl. verified technicians/companies: their account is in the customer app) → `/unsupported`. Group layouts guard the mode.

```
(auth)/sign-in  (auth)/join   unsupported
(trader)/inbox | products | finance | team | account    docs/UX_IA.md §2: الصندوق · منتجاتي · الفلوس · الفريق · حسابي
(factory)/inbox | catalog | finance | team | account     team role hides tabs (src/lib/teamRole.ts); inbox tab carries the waiting count, its header bell the unread count
trader/market (quote requests, full list)  trader/orders (shop orders, full list)  factory/cabin-orders (full list)   reached from the inbox type filter
trader/request/[id]  trader/market-settings  trader/orders/[id]
trader/products/{new,[id]}  trader/item-requests/{index,new}  trader/returns/{index,[id]}
factory/cabin-orders/[id]  factory/catalog/[id]  factory/catalog/pricing
account/{notifications,settings,settlements,whatsapp,link-phone,delete}  account/support/{index,new,[id]}  account/invoices/[id]
trader/products/bulk (bulk pricing; ?add=catalog opens «أضف من كتالوج مونترا»)  trader/coverage (store coverage governorates)
tenders  tenders/[id]   TENDERS: traders bid on SUPPLY tenders (inbox type filter → full list)
used/…   USED-MARKET: same routes as the customer app («منتجاتي» → «سوق المستعمل» in every mode)
fault-codes  fault-codes/[brand]/[model]/[code]   FAULT CODES: the customer app's screens without the request buttons (حسابي → «أكواد الأعطال»)
+native-intent   rewrites trader-portal links (trader.montralift.com): /market/<id> → /trader/request/<id>, /dashboard/… (README "App links (business app)"),
                 incl. /dashboard/tenders[/<id>] → /tenders[/<id>], /dashboard/used[/<id>] → /used[/<id>]
trader/request/[id] offer form: optional file (OfferFile → marketApi.uploadMarketFile, ≤ 1)
```

Every tab name exists in both groups: always link to tabs group-qualified (`/(trader)/finance`).
Add new screens only inside folders you own. Navigate with `router.push({ pathname: '/request/[id]', params: { id } })`
(typed routes are off; `node scripts/check-routes.js` verifies every literal target). Set a stack screen's title from inside it:
`<Stack.Screen options={{ title: t('…') }} />`; a tab screen can adjust its header with `<Tabs.Screen options={…} />` in its own file.

Push taps are routed by `apps/*/src/lib/notificationRoutes.ts` from the backend's `data.screen`
(contract: `backend/src/notifications/notification-push-route.ts`; `id` is the id the route needs, a push carrying
`notificationId` is marked read on tap). No screen or an unknown one opens the notifications inbox.

| App | `data.screen` → route |
| --- | --- |
| customer | `request` → `/request/[id]`, `rate-offer` → `/request/[id]?rate=<offerId>` (`requestId`), `verification` → `/settings/verification`, `store-order` → `/shop/orders/[id]`, `store-return` → `/shop/returns/[id]`, `wallet` → `/shop/wallet`, `project` → `/project/[id]`, `project-quote` (legacy) → `/project/[id]`, `service-request` → `/project/services/[id]`, `maintenance` → `/project/maintenance/[id]`, `cabin-order` → `/project/cabin-orders/[id]`, `tender` → `/tender/[id]`, `service-job` → `/technicians/jobs/[id]`, `rate-provider` → `/technicians/jobs/[id]?rate=<offerId>` (`jobId`), `provider-profile` → `/technicians/[id]`, `support-ticket` → `/support/[id]` (`ticketId`), `provider-job` → `/provider/job/[id]`, `provider-subscription` → `/provider/subscription`, `provider-contract` → `/provider/contract/[id]`, `tender-bid` → `/provider/tenders/[id]` |
| business (trader) | `trader-request` → `/trader/request/[id]`, `trader-order` → `/trader/orders/[id]` (sub-order id), `trader-return` → `/trader/returns/[id]`, `trader-project-order` (legacy, archived) → `/trader/orders` |
| business (factory) | `cabin-offer` / `cabin-order` → `/factory/cabin-orders/[id]` |
| business (both) | `support-ticket` → `/account/support/[id]`; a push for the other mode → `/account/notifications` |
| business (trader) | `tender-bid` → `/tenders/[id]` |
| business (any account that is not trader/factory) | `provider-job` / `provider-subscription` / `provider-contract` / `tender-bid` → `/unsupported` (account moved to the customer app) |
| both apps (every mode) | `used-listing` → `/used/[id]`, `used-wanted` → `/used/wanted/[id]`, `used-contacts` → `/used/contacts` |

## 3. Using `@montra/core`

Import only from `'@montra/core'` (never deep paths). Highlights:

- **Config**: `config.apiUrl`, `config.webUrl`, `config.traderWebUrl`. Montra's WhatsApp number is `useSupportWhatsapp()`: the admin's
  setting for the website, null while there is none (hide the entry then).
- **API**: `marketApi.createRequest(...)`, `marketApi.traderInbox({ tab: 'new' })`, `marketApi.categories()` (cached), `geoApi.countries(true)`… Each module
  exports typed functions and its types. Add new endpoints only to the API file you own, using `http.get/post/put/patch/delete`
  and `upload` from `./http`, with types mirroring the backend (read the controller + DTO in `backend/src`).
  Errors are `ApiError` (`status`, `message`, `isNetworkError`, `isTimeout`); a 401 on an authenticated call signs the user out.
- **Data loading**: `const { data, error, loading, refreshing, refresh, reload, setData } = useApi((signal) => api.x(id, …), [id])`.
  Render `<Loading/>` while `loading`, `<ErrorState error={error} onRetry={reload}/>` on error, `<EmptyState …/>` when empty,
  and pass `refreshing`/`refresh` to `Screen`/`FlatList` pull-to-refresh. `usePolling(refresh, 15000, isOpen)` for live lists.
  Infinite scroll: `usePagedList((page, signal) => api.list({ page, limit }), deps, { enabled })` (`loadMore`, `moreError`,
  `silentRefresh` for polling). Lists the server searches, filters and counts (trader orders, listings, returns):
  `useServerPagedList((q, signal) => api.listPage({ page: q.page, limit: q.limit, search: q.search, …statusFor(q.filter) }, signal), { initialFilter, landing? })`
  — bind `search`/`setSearch` to the field (debounced 350 ms) and `filter`/`setFilter` to the tabs (both restart at page 1,
  stale answers dropped), label tabs from `counts` (server per-status totals for the search, ignoring the tab),
  `loadMore` + `moreError` for the footer retry, `refresh` / `silentRefresh` / `reload`.
  Unread inbox count: `useUnreadNotifications((s) => s.count)` (kept in sync by the layouts; call `setCount`/`decrement` after marking read).
- **Session**: `useSession((s) => s.user)`, `s.status`, `s.signOut()`, `s.refreshMe()`; role helpers `isTrader(user)`, `businessModeFor(user)`.
  Customer app: gate actions with `const requireAuth = useRequireAuth(); if (!requireAuth()) return;` (`src/lib/auth.ts`).
  - From a tap only, never from an effect: a screen that opens the sign-in by itself opens it again each time it is closed
    (2026-12-23, the tender form: nobody could leave the login page). A private screen shows `<GuestGate title={…} />` or `<SignInPrompt />`.
  - A form a guest may fill in sends through `useSignedInAction(send)`: it goes out by itself after the sign-in, and nothing is sent when it is closed.
  - The `(auth)` modal is left with `finish(flow)` only: it closes whole, whatever steps it holds; closed without signing in, the person stays where they were.
- **The four states** (customer app and website): guest, customer, technician, company. `effectiveRole(user)` + `isVerifiedRole(user)`
  (`src/features/onboarding/roleRules.ts`) decide, from `/auth/me` alone. A guest has no role: always the common Home, whatever was answered in
  A-Welcome or whoever used the phone before (that answer only seeds the new account's `declaredRole`).
- **i18n**: `const { t, locale, dir, isRTL, setLocale, locales } = useI18n()`; `t('market.offers.title', { count })`.
  Plurals: a leaf may be `{ zero, one, two, few, many, other }` chosen by `count` (Arabic uses all six).
  Outside components use `getT()`. Shared words live in `common.*` (see `packages/core/src/i18n/common/ar.ts`).
- **Formatting**: `formatMoney(amount, currency, currencyDecimals, locale)` or `<Price amount currency decimals/>`
  (KWD/BHD/OMR/JOD/LYD/TND 3 decimals, IQD 0, Latin digits); `placeLabel(place, locale)`, `localizedName(row, locale)`,
  `relativeTime(date, t)`, `formatDate`, `flag('EG')`, `normalizeDigits(input)` on every numeric input,
  `joinList([city, region])` / `listSeparator()` instead of a hard-coded «، ».
- **Media**: `takePhoto()`, `pickImages(max)`, `uploadCompressedImage(picked)`, `uploadDocumentImage(picked)`,
  `pickDocuments(opts)` + `uploadDocument(path, doc)` (any-format files; market files: `marketApi.uploadMarketFile`,
  limits `MAX_REQUEST_FILES`, `MAX_OFFER_FILES`, `MARKET_FILE_MAX_MB`),
  `useVoiceRecorder()` + `uploadVoice(uri)`, `<VoiceNotePlayer uri/>`, `<ImageGrid images onAdd onRemove/>`.
- **UI kit**: `Screen, Text, Button, Input, Card, Badge, Chip, ListItem, SectionHeader, Divider, EmptyState, ComingSoon,
  ErrorState, Loading, Stars, Avatar, ImageGrid, ImageViewer, PhotoPager (swiped photos, «1 / 5»), Price, SearchField, SegmentedTabs,
  Modal (bottom sheet), CountryPicker, Icon, toast, CopyButton / copyToClipboard(value)` (expo-clipboard + toast).
  `Button variant="soft"` is the quiet action inside a card; the screen's one primary goes in `Screen footer`.
  Lists follow «Working-screen patterns» in `docs/MONTRA_DESIGN_SYSTEM.md` §7 (list first, filters in a sheet, rows in one card).
  Theme via `useTheme()` (`colors`, `spacing`, `radius`, `fontSize`) — do not hard-code colors.
- **Type & icons**: text goes through core `Text` (Tajawal, family picked by weight; never set `fontFamily` yourself).
  A raw `TextInput` takes `useFontStyle()('400')`. `Icon` names come from `packages/core/src/ui/iconMap.ts`
  (Feather line glyphs = the website's Lucide look; a few documented fallbacks); `npm run check:icons` fails on an
  unmapped name. Sizes: 20 in rows/buttons, 24 in bars; chevrons `textMuted`. Arrows/chevrons/send mirror in RTL by themselves.
- **Sign-in**: `<PhoneOtpForm onSignedIn askName/>` (already wired in both apps).

## 4. Conventions (review checklist)

- No user-facing string outside i18n catalogs. Arabic: short Modern Standard Arabic (no dialect). Every key exists in `ar`; add `en` too.
- RTL-safe: `marginStart/End`, `paddingStart/End`, `start/end`, `borderTopStartRadius`… never `left/right`. Directional icons get `flipRTL`.
  Phone numbers, codes and prices: `ltr` inputs. `flexDirection: 'row'` already mirrors in RTL.
- Every touchable has `accessibilityRole` + `accessibilityLabel` (and `accessibilityState` for toggles); targets ≥ 48 dp.
- Loading, empty and error states on every screen that loads data; disable buttons while submitting (`loading` prop).
- Weak networks: lists paginate (`page`, `limit`), images go through `uploadCompressedImage`, avoid refetch loops, keep polling ≥ 15 s.
- Minimal typing: prefer camera, voice, chips and pickers over free text; WhatsApp is the main contact channel (`Linking.openURL(contact.whatsappUrl)`).
- Small focused files; comments explain *why*. Put screen-specific components in your `src/features/<area>/` folder.
- No new dependencies without a change request (native modules affect both builds).

## 5. Checks (run before handing back)

From `mobile/`:

```bash
npm run check                                 # all of the below except typecheck-lite
node scripts/check.js                         # syntax check of every .ts/.tsx — must print "OK"
node scripts/check-routes.js                  # every literal router/href/pathname target has a route file
node scripts/check-i18n.js                    # used keys exist in ar + en, ar/en parity, no hard-coded UI text
node scripts/check-imports.js                 # @montra/core exports, package.json deps, expo-* pinned ~58.0.0
node scripts/check-rtl.js                     # no left/right styles, row-reverse or scaleX mirroring
node scripts/check-icons.js                   # every icon name is in the core icon map, every target is a real glyph
bash scripts/typecheck-lite.sh customer       # or: business | core | all
SHOW_NOISE=1 bash scripts/typecheck-lite.sh customer   # also list the filtered diagnostics
```

`typecheck-lite` runs the TypeScript compiler without `node_modules`: `react`, `react/jsx-runtime`, `zustand` and a loose
`react-native` are provided by `scripts/shims/*.d.ts` (so hooks, our own component props, stores and imperative RN APIs are
checked); every other package resolves to `any`. It filters only diagnostics caused by that (`TS2307` module not found,
`TS7016`, `TS2875`, `TS7026`, `TS2347`, implicit-any callback params `TS7006`/`TS7031`, `TS2503`/`TS2694`).
**Any remaining error is real — fix it.** Shims never ship; after `npm install`, `npm run typecheck` uses the real types.
