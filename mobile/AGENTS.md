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
| Projects/BOM/awarding (ترسية), quotes, Cabin Studio, cabin orders, services, assistant | folder `apps/customer/app/project/` |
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
| Tabs: market, orders, products | `apps/business/app/(trader)/market.tsx`, `orders.tsx`, `products.tsx` |
| Request + offer, market settings, orders, sub-orders, products, item requests, project RFQs, returns | folder `apps/business/app/trader/` |
| Components / logic | folder `apps/business/src/features/trader/` |
| API | `packages/core/src/api/trader.ts` (exported as `traderApi`); open-market trader calls already exist in `marketApi` |
| i18n | `apps/business/i18n/{ar,en}/trader.ts` |

### Agent `business-factory-shared` (business app, factory mode + shared screens)

| Area | Files |
| --- | --- |
| Factory tabs: cabin orders, catalog | `apps/business/app/(factory)/cabin-orders.tsx`, `catalog.tsx` |
| Finance + More (shared by both modes) | `apps/business/src/features/shared/FinanceScreen.tsx`, `MoreScreen.tsx`; the four one-line re-exports `app/(trader)/finance.tsx`, `more.tsx`, `app/(factory)/finance.tsx`, `more.tsx` |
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

## 2. Routes (expo-router)

Customer (`apps/customer/app`): guests can browse everything.

```
(tabs)/index | requests | store | projects | account      tabs (root Stack hides header for the group); Account carries the unread badge
(auth)/sign-in                                            modal; params: returnTo, from (set by requireAuth)
request/new  request/[id]?rate=<offerId>  request/offer/[offerId]?requestId=
notifications   settings/{verification,language,country,profile,delete-account}
shop/{search,brands,cart,checkout,quote,wallet,loyalty}  shop/category/[id]  shop/item/[id] (id or slug)  shop/brand/[id]
shop/orders/{index,[id]}  shop/returns/{index,new,[id]}
project/new  project/list  project/[id]/{index,offers}  project/quotes/{index,new,[id]}  project/studio
project/cabin-orders/{index,[id]}  project/services/{index,new,[id]}  project/maintenance/[id]  project/assistant
project/calculator  project/gallery/{index,[id]}           price calculator; projects gallery (completed projects)
shop/favorites  shop/cart-share/[token]                    saved items; import a ready cart link
+native-intent       rewrites storefront app links: /items/<slug> → /shop/item/<slug>, /market/requests[/<id>] → /requests | /request/<id>,
                     /market/rate/<offerId> → /request/offer/<offerId>, /market/r/<id> → /request/<id>, /cart/share/<token> → /shop/cart-share/<token>
```

Business (`apps/business/app`): `index.tsx` routes by role — TRADER → `/(trader)/market`,
CABIN_MANUFACTURER → `/(factory)/cabin-orders`, anything else → `/unsupported`. Group layouts guard the mode.

```
(auth)/sign-in  (auth)/join   unsupported
(trader)/market | orders | products | finance | more     More carries the unread badge in both modes
(factory)/cabin-orders | catalog | finance | more
trader/request/[id]  trader/market-settings  trader/orders/[id]  trader/sub-orders/[id] (→ orders/[id])
trader/products/{new,[id]}  trader/item-requests/{index,new}  trader/projects/{index,[id]}  trader/returns/{index,[id]}
factory/cabin-orders/[id]  factory/catalog/[id]  factory/catalog/pricing
account/{notifications,settings,settlements,whatsapp,link-phone,delete}  account/support/{index,new,[id]}  account/invoices/[id]
trader/products/bulk (bulk pricing)  trader/coverage (store coverage governorates)
+native-intent   rewrites trader-portal links (trader.montralift.com): /market/<id> → /trader/request/<id>, /dashboard/… (README "App links (business app)")
```

`/finance` and `/more` exist in both groups: always link to them group-qualified (`/(trader)/finance`).
Add new screens only inside folders you own. Navigate with `router.push({ pathname: '/request/[id]', params: { id } })`
(typed routes are off; `node scripts/check-routes.js` verifies every literal target). Set a stack screen's title from inside it:
`<Stack.Screen options={{ title: t('…') }} />`; a tab screen can adjust its header with `<Tabs.Screen options={…} />` in its own file.

Push taps are routed by `apps/*/src/lib/notificationRoutes.ts` from the backend's `data.screen`
(contract: `backend/src/notifications/notification-push-route.ts`; `id` is the id the route needs, a push carrying
`notificationId` is marked read on tap). No screen or an unknown one opens the notifications inbox.

| App | `data.screen` → route |
| --- | --- |
| customer | `request` → `/request/[id]`, `rate-offer` → `/request/[id]?rate=<offerId>` (`requestId`), `verification` → `/settings/verification`, `store-order` → `/shop/orders/[id]`, `store-return` → `/shop/returns/[id]`, `wallet` → `/shop/wallet`, `project` → `/project/[id]`, `project-quote` → `/project/[id]/offers`, `quote-request` → `/project/quotes/[id]`, `service-request` → `/project/services/[id]`, `maintenance` → `/project/maintenance/[id]`, `cabin-order` → `/project/cabin-orders/[id]`, `support-ticket` → `/notifications` |
| business (trader) | `trader-request` → `/trader/request/[id]`, `trader-order` → `/trader/orders/[id]` (sub-order id), `trader-return` → `/trader/returns/[id]`, `trader-project-order` → `/trader/projects/[id]` (`projectId`; list when only `projectOrderId`) |
| business (factory) | `cabin-offer` / `cabin-order` → `/factory/cabin-orders/[id]` |
| business (both) | `support-ticket` → `/account/support/[id]`; a push for the other mode → `/account/notifications` |

## 3. Using `@montra/core`

Import only from `'@montra/core'` (never deep paths). Highlights:

- **Config**: `config.apiUrl`, `config.webUrl`, `config.traderWebUrl`, `config.supportWhatsapp` (E.164 digits or null).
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
- **i18n**: `const { t, locale, dir, isRTL, setLocale, locales } = useI18n()`; `t('market.offers.title', { count })`.
  Plurals: a leaf may be `{ zero, one, two, few, many, other }` chosen by `count` (Arabic uses all six).
  Outside components use `getT()`. Shared words live in `common.*` (see `packages/core/src/i18n/common/ar.ts`).
- **Formatting**: `formatMoney(amount, currency, currencyDecimals, locale)` or `<Price amount currency decimals/>`
  (KWD/BHD/OMR/JOD/LYD/TND 3 decimals, IQD 0, Latin digits); `placeLabel(place, locale)`, `localizedName(row, locale)`,
  `relativeTime(date, t)`, `formatDate`, `flag('EG')`, `normalizeDigits(input)` on every numeric input,
  `joinList([city, region])` / `listSeparator()` instead of a hard-coded «، ».
- **Media**: `takePhoto()`, `pickImages(max)`, `uploadCompressedImage(picked)`, `uploadDocumentImage(picked)`,
  `useVoiceRecorder()` + `uploadVoice(uri)`, `<VoiceNotePlayer uri/>`, `<ImageGrid images onAdd onRemove/>`.
- **UI kit**: `Screen, Text, Button, Input, Card, Badge, Chip, ListItem, SectionHeader, Divider, EmptyState, ComingSoon,
  ErrorState, Loading, Stars, Avatar, ImageGrid, ImageViewer, Price, SegmentedTabs, Modal (bottom sheet), CountryPicker, Icon, toast,
  CopyButton / copyToClipboard(value)` (expo-clipboard + toast).
  Theme via `useTheme()` (`colors`, `spacing`, `radius`, `fontSize`) — do not hard-code colors.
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
bash scripts/typecheck-lite.sh customer       # or: business | core | all
SHOW_NOISE=1 bash scripts/typecheck-lite.sh customer   # also list the filtered diagnostics
```

`typecheck-lite` runs the TypeScript compiler without `node_modules`: `react`, `react/jsx-runtime`, `zustand` and a loose
`react-native` are provided by `scripts/shims/*.d.ts` (so hooks, our own component props, stores and imperative RN APIs are
checked); every other package resolves to `any`. It filters only diagnostics caused by that (`TS2307` module not found,
`TS7016`, `TS2875`, `TS7026`, `TS2347`, implicit-any callback params `TS7006`/`TS7031`, `TS2503`/`TS2694`).
**Any remaining error is real — fix it.** Shims never ship; after `npm install`, `npm run typecheck` uses the real types.
