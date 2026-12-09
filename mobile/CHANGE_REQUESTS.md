# Change requests

Append-only. Feature agents: if you need a change in a file you do not own (anything in `packages/core`
outside your `api/<owned>.ts`, any `_layout.tsx`, `i18n/index.ts`, `src/lib/*`, `nav` namespace,
`notificationRoutes.ts`, `app.config.ts`, `package.json`), add a section below instead of editing it.
The parent session integrates them.

Format:

```
## <agent name> — <short title>
- File(s): …
- Change: … (exact signature / snippet if possible)
- Why: …
```

---

## foundation — backend: app token for email/password sign-in
- File(s): backend/src/auth/auth.controller.ts (`POST /auth/login`), dto/login.dto.ts
- Change: accept `client: 'app'` like `/auth/otp/verify` and return `token` in the body for it (no cookie).
- Why: the login endpoint only sets an httpOnly cookie (`withoutToken`), so the business app cannot sign in
  traders whose account has no verified phone. Today the business sign-in screen tells them to ask support to
  add their phone. When this lands, add `authApi.login({ email, password })` in core and an email tab in
  `apps/business/app/(auth)/sign-in.tsx`.
- Status: out of scope for the mobile integration pass (backend). App side already present: `authApi.login` + `EmailSignInForm` in the business sign-in.

## foundation — trader portal: link a phone in settings
- File(s): frontend-trader settings page
- Change: a "phone for the mobile app" field using `POST /auth/otp/request` + `POST /auth/otp/link`.
- Why: lets email-only traders enable phone sign-in themselves (no web UI calls `/auth/otp/link` yet).
- Status: out of scope (frontend-trader); not touched in the integration pass.

## foundation — backend: do not create customer accounts from the business app
- File(s): backend/src/auth/phone-auth.service.ts (`verify`)
- Change: optional `audience: 'business'` on `/auth/otp/verify` that refuses to create a new user (401/404 with a clear message).
- Why: an unknown number signing into the business app currently creates a CUSTOMER account and lands on
  the "this app is for traders" screen.
- Status: out of scope (backend). App side already sends `audience` (`VerifyOtpInput.audience`).

## foundation — backend: token renewal for app clients
- File(s): backend/src/common/interceptors/session-refresh.interceptor.ts
- Change: for Bearer callers with `X-Montra-Client: *-app`, return a renewed token in a response header
  (e.g. `X-Session-Token`) when past half-life; core's http client would store it.
- Why: app tokens are never renewed (only cookies are), so app users are signed out when `JWT_EXPIRE` (default 30d) elapses; the app then shows sign-in again.
- Status: out of scope (backend). App side already stores a renewed `X-Session-Token` (core http `onTokenRenewed`).

## customer-market — `marketApi.categories()` for the request form
- File(s): packages/core/src/api/market.ts (+ re-export the type from index.ts)
- Change:
  ```ts
  export interface MarketCategory { id: string; name: string; nameAr: string | null; parentId: string | null; children?: MarketCategory[] }
  /** Active parents with their active children (public). backend/src/categories/categories.controller.ts GET /categories */
  export function categories(): Promise<MarketCategory[]> { return http.get('/categories', undefined, { auth: false }); }
  ```
- Why: the request form's optional category picker needs it and customer-market owns no API file. Until it lands,
  `apps/customer/src/features/market/categories.ts` calls `http.get('/categories')` itself (cached per session);
  swap its `getCategories()` body for `marketApi.categories()` afterwards. Note category rows use `name`/`nameAr`
  (no `nameEn`) and `translations` is `{ fr: { name } }`, so `localizedName()` does not fit them — the feature has `categoryName()`.
- Status: done — `marketApi.categories()` (cached per session, failed loads retried) + `MarketCategory` type exported; `features/market/categories.ts` now delegates to it and keeps only the display helpers.

## customer-market — support WhatsApp number in config
- File(s): packages/core/src/config.ts, apps/customer/eas.json (env)
- Change: `supportWhatsapp: process.env.EXPO_PUBLIC_SUPPORT_WHATSAPP || null` (E.164 digits) in `config`.
- Why: the Account tab shows «المساعدة عبر واتساب» only when a number exists. `src/features/account/links.ts`
  already reads `config.supportWhatsapp` defensively, so the entry appears with no further change once the field exists.
- Status: done — `config.supportWhatsapp` from `EXPO_PUBLIC_SUPPORT_WHATSAPP` (digits only, null when unset/too short), documented in README; `links.ts` reads it directly. No number added to `eas.json` (unknown — set it per profile).

## customer-market — unread badge on the Account tab (optional)
- File(s): apps/customer/app/(tabs)/_layout.tsx
- Change: `tabBarBadge` on the `account` tab from `notificationsApi.unreadCount()` (refresh on app foreground / push received).
- Why: the unread count is shown inside the Account tab, but a badge on the tab itself would surface new offers
  for users who do not have push enabled.
- Status: done — shared core store `useUnreadNotifications` + `useUnreadNotificationsSync` (refresh on sign-in, app foreground, push received; no polling). Badge on the customer Account tab and on the business More tab (both modes); inboxes and push taps (`notificationId`) update it.

## business-trader — More tab: links to the trader screens that have no tab
- File(s): apps/business/src/features/shared/MoreScreen.tsx (agent business-factory-shared)
- Change: in trader mode (`businessModeFor(user) === 'trader'`) add list items:
  `router.push('/trader/projects')` («طلبات المشاريع»), `router.push('/trader/returns')` («المرتجعات»),
  `router.push('/trader/item-requests')` («طلبات إضافة الأصناف»), `router.push('/trader/market-settings')` («إعدادات الطلبات»).
  Labels can reuse `t('trader.screens.projects')`, `t('trader.screens.returns')`, `t('trader.screens.itemRequests')`, `t('trader.screens.marketSettings')`.
- Why: today these are reachable only from shortcuts inside the Orders / Products / Market tabs; the portal lists them in its sidebar.
- Status: done — MoreScreen shows projects / returns / item requests / market settings in trader mode only, and the price book (`/factory/catalog/pricing`) in factory mode only.

## business-trader — push routes for orders and returns (when the backend sends them)
- File(s): apps/business/src/lib/notificationRoutes.ts; backend push senders (sub-orders assignment, returns.service)
- Change: map `data.screen` `'trader-order'` → `{ pathname: '/trader/orders/[id]', params: { id: data.id } }` (id = sub-order id),
  `'trader-return'` → `{ pathname: '/trader/returns/[id]', params: { id: data.id } }`,
  `'trader-project-order'` → `{ pathname: '/trader/projects/[id]', params: { id: data.projectId } }`.
  `/trader/sub-orders/[id]` already forwards to `/trader/orders/[id]`.
- Why: the backend only pushes `trader-request` today (open market). Assigned orders and new returns are time-critical
  for suppliers; once the backend pushes them these routes exist and work.
- Status: done — `trader-order`, `trader-return`, `trader-project-order` mapped (project screen keyed by `projectId`; falls back to the projects list when only `projectOrderId` is sent). Routing is by mode: trader screens never open in factory mode.

## business-trader — backend: pagination on trader lists
- File(s): backend/src/sub-orders/sub-orders.controller.ts (`GET /sub-orders/trader`), supplier-listings.controller.ts
  (`GET /supplier/listings`, `GET /supplier/listings/available-items`), returns.controller.ts (`GET /returns/trader`)
- Change: optional `page`/`limit` (+ `q` for available-items) returning `{ items, total, page, limit }` when given.
- Why: these return whole lists; `available-items` is the entire catalog, a heavy download on weak mobile networks.
  The app filters locally and caps rendering at 200 catalog rows until this lands.
- Status: done (app side) — `traderApi.list{SubOrders,Listings,Returns}Page(q, signal)` send `page`/`limit` and accept both the array and `{items,total,page,limit}`; the whole-list functions also accept both shapes. `availableItems({ search, limit })` searches server-side (debounced) in `trader/products/new`.
  Follow-up (done, backend + app): with `page` the three lists also take `search` and `status` (comma list; listings `lowStock=true`) and answer `counts` (per status + `all`, listings + `lowStock`; search applied, status filter not). Orders, products and returns are server-paged infinite scroll with core `useServerPagedList` (debounced server search, tabs from `counts`); `useProgressiveList` was removed.

## business-trader — printing delivery notes / invoices in the app
- File(s): apps/business/package.json
- Change: add `expo-print` (SDK 58) so the app can print `GET /sub-orders/:id/delivery-note/html` and
  `GET /trader/project-orders/:id/{invoice,delivery-note}-html` with `Print.printAsync({ html })`.
- Why: without it the order screens link to the trader portal page (expo-web-browser) for printing.
- Status: done — `expo-print` added; `traderApi.subOrderDeliveryNoteHtml`, `projectOrderInvoiceHtml`, `projectOrderDeliveryNoteHtml`; order and project screens show print buttons (delivery note only once SHIPPED/DELIVERED, as the backend requires) with the portal link kept as a fallback.

## business-factory-shared — push for cabin offers and support replies (backend + notificationRoutes)
- File(s): backend cabin-assignment.service.ts (offer created), support.service.ts (`addMessage` by admin);
  `apps/business/src/lib/notificationRoutes.ts`
- Change: send an app push with `data: { screen: 'cabin-order', id: <cabinOrderId> }` when an order is offered to
  a factory (offers expire, so the in-app inbox alone is too slow), and `{ screen: 'support-ticket', id }` on a
  support reply. Then map in `resolveNotification`:
  ```ts
  case 'cabin-order':
    return (data.id ? { pathname: '/factory/cabin-orders/[id]', params: { id: data.id } } : '/(factory)/cabin-orders') as Href;
  case 'support-ticket':
    return (data.id ? { pathname: '/account/support/[id]', params: { id: data.id } } : '/account/support') as Href;
  ```
- Why: today no push carries a cabin or support screen (only `request`, `rate-offer`, `trader-request`,
  `verification`), so a factory learns about an offer only by opening the app. The in-app notifications list already
  maps the web links (`/dashboard/cabin-orders/<id>`, `/dashboard/support/<id>`) via
  `src/features/shared/notificationTarget.ts`.
- Status: done (app side) — `cabin-offer` / `cabin-order` → `/factory/cabin-orders/[id]` in factory mode, `support-ticket` → `/account/support/[id]` in both modes; the backend part landed separately.

## business-factory-shared — AGENTS.md route list
- File(s): `mobile/AGENTS.md` §2 (business routes)
- Change: replace `account/{notifications,support,settings,settlements}` with
  `account/{notifications,settings,settlements,whatsapp,link-phone}  account/support/{index,new,[id]}  account/invoices/[id]`
  and add `factory/catalog/pricing` next to `factory/catalog/[id]`.
- Why: new screens inside my owned folders (`app/account/support.tsx` became the folder `app/account/support/`).
- Status: done — AGENTS.md §2 lists every route file of both apps.

## business-factory-shared — optional: expo-clipboard
- File(s): `apps/business/package.json`
- Change: add `expo-clipboard` (~58.0.0) if you want "copy" buttons.
- Why: the WhatsApp link code and the platform bank account are currently shared with the system share sheet
  (`Share.share`) because no clipboard module ships. Not blocking.
- Status: done — `expo-clipboard` in both apps; core `CopyButton` / `copyToClipboard`; the WhatsApp link code and the platform bank account now have copy buttons instead of the share sheet.

## business-factory-shared — backend: expose a design preview to factories (optional)
- File(s): backend/src/cabin/cabin-manufacturer-view.ts (`toManufacturerOrderView`)
- Change: add a manufacturer-safe preview (e.g. `design.previewImage` / a signed read-only studio share link) to the view.
- Why: the factory order screen can only show the frozen spec as text; the view exposes no image or 3D link, so the
  app tells the factory to build from the spec. The screen will render an image as soon as one is sent.
- Status: out of scope (backend); not touched.

## customer-store — push taps for store orders, returns and wallet
- File(s): apps/customer/src/lib/notificationRoutes.ts (+ backend push payloads in backend/src/notifications)
- Change: route `data.screen` values `store-order` → `/shop/orders/[id]` (param `orderId`), `store-return` →
  `/shop/returns/[id]` (param `returnId`), `wallet` → `/shop/wallet`. The backend currently stores only
  `metadata: { orderId }` on order notifications (e.g. "receipt received", deposit required) and sends no
  `screen` for them; it would need to add `screen: 'store-order', orderId` to those pushes.
- Why: a "transfer confirmed / order shipped" push should open the order, not the home tab.
- Status: done — `store-order` → `/shop/orders/[id]`, `store-return` → `/shop/returns/[id]`, `wallet` → `/shop/wallet` (reads `id`, falling back to `orderId` / `returnId`).

## customer-store — open montralift.com product links in the app
- File(s): apps/customer/app.config.ts (iOS associatedDomains, Android intentFilters), web `/.well-known` files
- Change: universal/app links for `https://montralift.com/items/*` mapped to `/shop/item/[id]` (the screen
  already accepts a slug as `id` and resolves it with `GET /client/items/slug/:slug`).
- Why: the item screen shares `${webUrl}/items/<slug>` on WhatsApp; with app links, a technician who
  receives it opens the product straight in the app.
- Status: done (app side) — `associatedDomains` + Android `intentFilters` (autoVerify) for `/items/*` and `/market/requests*`, rewritten by `app/+native-intent.tsx` to `/shop/item/[id]` and `/request/[id]`. The storefront still has to serve `/.well-known/apple-app-site-association` and `assetlinks.json` (contents in README "App links").

## customer-store — copy buttons for bank details (optional dependency)
- File(s): apps/customer/package.json
- Change: add `expo-clipboard` (~58.0.0) so BankDetailsCard can show "copy" buttons next to the account
  number / IBAN / InstaPay handle.
- Why: today the values are `selectable` (long-press to copy) because no clipboard module is installed.
- Status: done — copy buttons next to account number, IBAN, InstaPay handle and the transfer reference; the long-press hint was removed.

## customer-store → customer-market — store links on the Account tab
- File(s): apps/customer/app/(tabs)/account.tsx (owned by customer-market)
- Change: list items linking to `/shop/orders`, `/shop/returns`, `/shop/wallet`, `/shop/loyalty`
  (the Store tab already has them under "مشترياتي"; the account tab is where users look for orders/wallet).
- Why: discoverability; the screens require sign-in and show a sign-in prompt for guests.
- Status: done — Account tab (signed in) has «مشترياتي» (orders, returns, wallet, loyalty) and «مشروعاتي وخدماتي» (projects, quotes, cabin orders, services) sections.

## customer-store → customer-projects — quote requests created from the cart
- File(s): apps/customer/app/project/quotes/* (owned by customer-projects)
- Change: none required; FYI `shop/quote.tsx` posts the cart to `POST /quote-requests` via
  `storeApi.submitCartQuote` and, on success, links signed-in users to `/project/quotes`. If `projectsApi`
  also wraps `POST /quote-requests`, keep the payload identical (`CartQuoteInput` in core api/store.ts).
- Why: one quote-request flow from two entry points.
- Status: done (no change needed) — FYI only.

## customer-projects — frontend-client: Cabin Studio app bridge (`window.__MONTRA_APP__`)
- File(s): frontend-client `components/studio/useStudioActions.ts`, `components/studio/AuthGateDialog.tsx`,
  `components/studio/StudioTopBar.tsx` (+ `ease/Guidance.tsx`, the two `router.push("/design-cabin/review")` calls),
  `app/design-cabin/review/page.tsx`, `components/studio/ExportMenu.tsx`, site header/footer on `/studio`.
- Change: when `typeof window !== "undefined" && window.__MONTRA_APP__` (injected by the customer app before the page loads;
  shape `{ app, platform, version, locale, signedIn, bridgeVersion: 1, postMessage(type, payload) }`):
  - Auth gate: instead of linking to `/login`/`/register`, call `__MONTRA_APP__.postMessage('auth-required')`
    (the app opens its native sign-in and reloads the studio with the session; the design stays in local storage).
  - Order button: save the design (existing `save()`), then `postMessage('order-request', { designId })` instead of
    navigating to `/design-cabin/review`; the app shows its own confirm sheet and calls `POST /cabin/designs/:id/submit`.
  - After a successful save: `postMessage('design-saved', { designId })`. If the review page is still used in the app,
    after `submitCabinDesign` succeed: `postMessage('order-created', { orderId })` (the app also intercepts `/cabin-orders/:id`).
  - Hide the storefront header/footer and the logo link to `/` (the app has its own header and close button), and in
    ExportMenu avoid `window.open("", "_blank")` (blank windows do not exist in the WebView): download directly or
    fall back to same-tab navigation.
  - Messages are `{ source: 'montra-studio', type, payload }` JSON strings (helper already provided by the app's `postMessage`).
- Why: today the studio works in the app (signed-in API calls get a Bearer header from the injected script, and
  `/login` / `/cabin-orders/:id` navigations are intercepted natively), but ordering goes through the web review page
  and the auth gate links are web-only. The bridge makes ordering and sign-in fully native. Contract lives in
  `mobile/apps/customer/src/features/projects/cabin/studioBridge.ts` (`parseStudioMessage`).
- Status: done — web side landed (frontend-client/lib/studio/app-bridge.ts). App side updated: messages drive the flows (URL interception is a fallback only, since Next.js client navigation never reaches it), one reload-with-session then a toast instead of a reload loop, `order-created` opens the native cabin order, the "saved" toast is dropped when an `order-request` for the same design follows, and exports (`<a download>` blob/data) and `window.print()` are handed to the app (expo-file-system + expo-sharing, expo-print).

## customer-projects — backend: short-lived, studio-scoped token for the WebView
- File(s): backend/src/auth (new `POST /auth/webview-token`), common/auth/session-cookie.ts / jwt strategy.
- Change: return a token valid ~30 min with a claim limiting it to the cabin + auth/me routes (or at least a short TTL),
  for Bearer callers with `X-Montra-Client: customer-app`. The app would inject that token into the studio instead of
  the 30-day session token.
- Why: the studio page holds the injected token in its JS context while open (third-party scripts on the storefront
  could in theory read it). Scoping/shortening it limits the blast radius. Until then the app injects the session
  token only on the storefront origin and only attaches it to requests for `config.apiUrl`.
- Status: done (agent PARITY) — `POST /cabin/studio-token` returns a one-time 10-minute exchange token; the injected
  script trades it at `POST /auth/exchange` for an httpOnly storefront cookie holding a studio-scoped token (cabin
  routes + GET /auth/me, 4 h, never renewed; backend `cabin/studio-session.ts`). The session token no longer enters the
  page. Guests clear a leftover studio cookie with `DELETE /auth/exchange`.

## customer-projects — backend + notificationRoutes: push taps for projects, quotes, services, cabin orders
- File(s): backend notifications for project quotes (projects/project-quotes.service.ts publish), quote requests
  (quote-requests.service.ts sendQuote), service requests (service-requests-admin.service.ts schedule/quote/confirm),
  cabin orders (cabin-orders/deposit-escrow), maintenance invoices (maintenance-cron); and
  `apps/customer/src/lib/notificationRoutes.ts`.
- Change: send `data.screen` + id and map in the customer resolver:
  `project` → `{ pathname: '/project/[id]', params: { id } }`, `project-quote` → `/project/[id]/offers`,
  `quote-request` → `/project/quotes/[id]` (id), `service-request` → `/project/services/[id]`,
  `cabin-order` → `/project/cabin-orders/[id]`, `maintenance` → `/project/maintenance/[id]`.
- Why: these flows wait on Montra (quotation ready, visit scheduled, receipt rejected, invoice due); today no push opens them.
- Status: done (app side) — `project`, `project-quote`, `quote-request`, `service-request`, `maintenance`, `cabin-order` mapped; unknown or missing screens open the notifications inbox.

## customer-projects — new routes inside `apps/customer/app/project/` (FYI for AGENTS.md route list)
- File(s): mobile/AGENTS.md §2 (customer routes).
- Change: add `project/list`, `project/services/[id]`, `project/maintenance/[id]`.
  Part suggestion cards in the assistant open `/shop/item/[id]` (customer-store route from AGENTS.md).
- Why: keep the route map complete for other agents (e.g. notifications, deep links).
- Status: done — added to AGENTS.md §2.

## PARITY → MARKET-CORE: «شارك الطلب» on the request detail
- File(s): `apps/customer/app/request/[id].tsx` (header), web `frontend-client/app/market/requests/[id]/RequestDetailClient.tsx`.
- Change: mount `<ShareRequestButton requestId={id} reference={data.reference} />` (from
  `src/features/growth/ShareRequestButton.tsx`) in the request screen's `headerRight`, owner only. On the web, a share
  button with `${origin}/market/r/${id}`.
- Why: the share link (`/market/r/<id>`) shows only a public-safe teaser (backend `GET /public/market/requests/:id`:
  reference, category, country, offer count) and opens the request in the app for its owner (+native-intent). The
  component, link, web teaser page and app-link mapping are ready; only the button placement is in your screens.
- Status: done — mounted by main (app header, web header button).

## PROVIDERS (2026-12-01): entry points to the technicians directory

**Done by PROVIDERS-2 (2026-11-30):** Home row, Projects hub card and Account «طلبات الفنيين» in the customer app; business
`+native-intent` maps `/provider/jobs/<id>` and `/provider`. Customer-app `/technicians…` paths already pass through 1:1.

- `customer-market` (Home tab `apps/customer/app/(tabs)/index.tsx` and/or Account tab): add an entry «اطلب فني» → `/technicians/request`
  and «الفنيون والشركات» → `/technicians`, and on Account «طلبات الفنيين» → `/technicians/jobs`. Screens, i18n
  (`services.screens.*`) and API (`servicesApi`) exist; until then the screens open only from pushes and links.
- foundation (`+native-intent`): rewrite storefront links `/technicians[/<id>]`, `/technicians/jobs[/<id>]` to the same app paths
  (they match 1:1), and in the business app `/provider/jobs/<id>` → `/provider/job/<id>`.

## CONCIERGE item 2 (2026-12-10): trader reply link opens the business app

Foundation files touched by the concierge agent (additive, as growth item 4 did for the customer app): `apps/business/app.config.ts`
(storefront hosts in `associatedDomains` + an Android intent filter for `/r/` only), `app/+native-intent.tsx` (`/r/<token>` →
`/trader/reply-link/<token>`), `packages/core/src/api/market.ts` (`traderResolveReplyLink`). New screen `app/trader/reply-link/[token].tsx`
+ `trader.replyLink.*` strings. Needs a new native build; the owner must add the business app to the storefront's AASA / assetlinks.
- Status: done.

## CONCIERGE item 1 (2026-12-10): any-channel requests (WhatsApp / phone) — mobile impact

- `packages/core/src/api/market.ts`: new read-side type `PartRequestSource` (`APP | WEB | WHATSAPP | PHONE`). Customer apps still send
  only `APP` / `WEB`; the server sets `WHATSAPP` / `PHONE` for requests an admin opens (`POST /admin/concierge/requests`).
- Business app: NO admin screen. The admin role has no mobile surface (admin work lives in frontend-admin: the WhatsApp inbox
  «افتح طلب» and `/dashboard/concierge`), so there is nothing to mirror there; the mobile apps get no admin-only code.
- Customer side: a shadow customer signs in with the normal phone OTP (same screen) and sees the request the team opened. The
  tracking link is the web page `/t/<token>`; opening it in the app is not wired (needs the storefront in the apps' associated
  domains, like growth item 4 / concierge item 2) — owner's call.
- Status: types done; deep link for `/t/` open.
