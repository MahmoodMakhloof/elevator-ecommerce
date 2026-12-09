# Montra mobile (مونترا)

Two Expo (React Native) apps and the package they share, in one npm-workspaces monorepo.

| Workspace | What | IDs |
| --- | --- | --- |
| `apps/customer` | **مونترا** — technicians, installers, building owners: request parts (camera/voice), compare offers, store, projects, Cabin Studio | slug `montra`, scheme `montra://`, bundle/package `com.montralift.app` |
| `apps/business` | **مونترا للأعمال** — traders and cabin factories (mode picked from the account role) | slug `montra-business`, scheme `montra-business://`, `com.montralift.business` |
| `packages/core` | `@montra/core` — API client + typed endpoints, session, i18n/RTL, formatting, push, camera/voice, UI kit | — |

Target: **Expo SDK 58** (React Native 0.88, React 19.2), expo-router, zustand. Arabic is the default language and the UI is RTL-first; English is second.

## Setup

```bash
cd mobile
npm install                      # installs all workspaces (hoisted to mobile/node_modules)

cd apps/customer                 # or apps/business
npx expo install --fix           # aligns native module versions with the installed SDK
npx expo start                   # press a / i, or scan with a development build
```

`expo` and every `expo-*` package are pinned `~58.0.0` (since SDK 55 they share the SDK major).
Non-Expo native libraries (`react-native`, `react-native-screens`, `react-native-safe-area-context`,
`react-native-webview`, `@expo/vector-icons`) are pinned to sensible current majors; **`npx expo install --fix`
corrects them** to the exact versions SDK 58 expects. Run `npx expo-doctor` if anything looks off.

Expo Go works for most screens. Push notifications, `expo-updates` reloads and some permissions need a
**development build** (`eas build --profile development`).

### Environment variables

| Variable | Default | Notes |
| --- | --- | --- |
| `EXPO_PUBLIC_API_URL` | `https://api.montralift.com/api/v1` | Include `/api/v1`. Staging: `https://test-api.montralift.com/api/v1`. For a local backend on a phone use your LAN IP, not `localhost`. |
| `EXPO_PUBLIC_WEB_URL` | `https://montralift.com` | Storefront (Cabin Studio WebView, share links). |
| `EXPO_PUBLIC_TRADER_WEB_URL` | `https://trader.montralift.com` | Trader portal links. |
| `EXPO_PUBLIC_SUPPORT_WHATSAPP` | unset | Montra support WhatsApp number, E.164 (`+20 100 123 4567` or `201001234567`; non-digits are stripped). When unset, the customer Account tab hides «المساعدة عبر واتساب». Add it per profile in `eas.json` `env`. |
| `EAS_PROJECT_ID` | placeholder | Read by `app.config.ts` into `extra.eas.projectId` and the updates URL. |

`EXPO_PUBLIC_WEB_URL` also sets the host the customer app claims for app links (below).

Put local values in `apps/<app>/.env` (git-ignored). `EXPO_PUBLIC_*` values are inlined at build time, so
restart `expo start` after changing them. Per-profile values for EAS builds are in each `eas.json`.

## Builds (EAS)

```bash
npm i -g eas-cli && eas login
cd apps/customer
eas init                         # creates the EAS project; put its id in EAS_PROJECT_ID (or app.config.ts)
eas build --profile development  # dev client for daily work
eas build --profile preview      # internal APK / ad-hoc build against staging
eas build --profile production   # store builds (auto-incremented build numbers)
eas submit --profile production
```

- **Push notifications need a real EAS `projectId`** (`getExpoPushTokenAsync` requires it). Until it is set,
  `registerForPushNotifications()` returns `{ status: 'unavailable', reason: 'no-project-id' }` and the app works without push.
  Android also needs FCM credentials uploaded with `eas credentials`; iOS needs an APNs key (EAS can create it).
- Each app is its own EAS project (two `projectId`s).
- `runtimeVersion` follows the app version, so OTA updates (`eas update --channel production`) only reach builds with the same native layer.
- Add the store assets listed in `apps/*/assets/README.md` before a store build.

## App links (customer app)

Storefront links shared on WhatsApp open in the app when it is installed:

| Web URL | App route |
| --- | --- |
| `https://montralift.com/items/<slug>` | `/shop/item/<slug>` (the item screen resolves slugs) |
| `https://montralift.com/market/requests/<id>` | `/request/<id>` |
| `https://montralift.com/market/requests` | `/requests` |
| `https://montralift.com/market/rate/<offerId>` | `/request/offer/<offerId>` (WhatsApp template `montra_rate_trader`) |
| `https://montralift.com/cart/share/<token>` | `/shop/cart-share/<token>` (ready cart link) |
| `https://montralift.com/technicians/jobs/<id>` | `/technicians/jobs/<id>` |
| `https://montralift.com/tenders/<id>` | `/tender/<id>` |
| `https://montralift.com/orders/<id>` (also `…/invoice`, `…/review`) | `/shop/orders/<id>` |
| `https://montralift.com/cabin-orders/<id>` | `/project/cabin-orders/<id>` |
| `https://montralift.com/used/<id>` (and `new`, `mine`, `seller/<id>`, `wanted/<id>`…) | same path |
| `https://montralift.com/support/<id>` | `/support/<id>` |
| `https://montralift.com/guides` and `/guides/<slug>` | same path (native maintenance guide) |

`apps/customer/app.config.ts` declares `ios.associatedDomains` (`applinks:montralift.com`, `applinks:www.montralift.com`)
and an Android `intentFilters` entry with `autoVerify` for those path prefixes; `app/+native-intent.tsx` rewrites the
web path to the app route before expo-router matches it. The OS only hands the link to the app once the **website**
proves the association — add these two files to the storefront (`frontend-client/public/.well-known/`), served over
HTTPS from both hosts with `Content-Type: application/json` and **no redirect**:

`/.well-known/apple-app-site-association` (no file extension):

```json
{
  "applinks": {
    "details": [
      {
        "appIDs": ["<APPLE_TEAM_ID>.com.montralift.app"],
        "components": [
          { "/": "/items/*" },
          { "/": "/market/requests" },
          { "/": "/market/requests/*" },
          { "/": "/market/rate/*" },
          { "/": "/cart/share/*" },
          { "/": "/technicians/jobs/*" },
          { "/": "/tenders/*" },
          { "/": "/orders/*" },
          { "/": "/cabin-orders/*" },
          { "/": "/used/*" },
          { "/": "/support/*" },
          { "/": "/guides" },
          { "/": "/guides/*" }
        ]
      }
    ]
  }
}
```

`/.well-known/assetlinks.json`:

```json
[
  {
    "relation": ["delegate_permission/common.handle_all_urls"],
    "target": {
      "namespace": "android_app",
      "package_name": "com.montralift.app",
      "sha256_cert_fingerprints": ["<SHA-256 of the app signing key>"]
    }
  }
]
```

The Team ID is in the Apple developer account; the Android fingerprint is shown by `eas credentials` (and, with Play
App Signing, under Play Console → App integrity — list both the upload and the Play signing key). After changing
the associated domains, rebuild the app (they are native config). Test with
`npx uri-scheme open "https://montralift.com/items/<slug>" --android` or by tapping a link in Notes/WhatsApp
(pasting in the browser address bar never opens the app).

## App links (business app)

Trader-portal links (the WhatsApp `montra_part_request` button, dashboard links) open in «مونترا للأعمال»:

| Web URL (`https://trader.montralift.com`) | App route |
| --- | --- |
| `/market/<id>` | `/trader/request/<id>` |
| `/dashboard/market`, `/dashboard/market/<id>`, `/dashboard/market/settings` | `/(trader)/market`, `/trader/request/<id>`, `/trader/market-settings` |
| `/dashboard/orders[/<subOrderId>]`, `/dashboard/sub-orders/<id>` | `/(trader)/orders`, `/trader/orders/<id>` |
| `/dashboard/returns[/<id>]`, `/dashboard/projects[/<id>]` | `/trader/returns[/<id>]`, `/trader/projects[/<id>]` |
| `/dashboard/listings`, `/dashboard/listings/<id>`, `/dashboard/listings/quick-edit`, `/dashboard/listings/new` | `/(trader)/products`, `/trader/products/<id>`, `/trader/products/bulk`, `/trader/products/new` |
| `/dashboard/notifications`, `/dashboard/support`, `/dashboard` | `/account/notifications`, `/account/support`, `/` |

`apps/business/app.config.ts` declares `ios.associatedDomains` (`applinks:trader.montralift.com`, host from
`EXPO_PUBLIC_TRADER_WEB_URL`) and an Android `intentFilters` entry (`autoVerify`, prefixes `/market/` and `/dashboard`);
`app/+native-intent.tsx` maps the path (anything else, e.g. `/login`, stays as is). Serve from the trader portal
(`frontend-trader/public/.well-known/`, HTTPS, `application/json`, no redirect):

`/.well-known/apple-app-site-association`:

```json
{
  "applinks": {
    "details": [
      {
        "appIDs": ["<APPLE_TEAM_ID>.com.montralift.business"],
        "components": [
          { "/": "/market/*" },
          { "/": "/dashboard" },
          { "/": "/dashboard/*" }
        ]
      }
    ]
  }
}
```

`/.well-known/assetlinks.json`:

```json
[
  {
    "relation": ["delegate_permission/common.handle_all_urls"],
    "target": {
      "namespace": "android_app",
      "package_name": "com.montralift.business",
      "sha256_cert_fingerprints": ["<SHA-256 of the business app signing key>"]
    }
  }
]
```

Unmapped dashboard pages (e.g. `/dashboard/balance`) open the app at its home; if that is unwanted, narrow the
`components` above. Rebuild after changing associated domains.

### Trader reply link (`/r/<token>`, storefront host)

The signed reply link the market sends (`https://montralift.com/r/<token>`, WhatsApp URL button `montra_part_request_link`, in-app notice)
also opens the business app: `app.config.ts` adds the storefront hosts (`EXPO_PUBLIC_WEB_URL`, default `montralift.com` + `www.`) to
`ios.associatedDomains` and a second Android `intentFilters` entry that claims ONLY `/r/` there (the customer app keeps the rest).
`+native-intent` maps `/r/<token>` → `/trader/reply-link/<token>`, which (signed in as the trader the link was sent to) asks
`GET /trader/market/reply-link/:token` for the request id and replaces itself with `/trader/request/<id>`; signed out, another account's
link, an expired/closed link or offline → it opens the light web reply page `…/r/<token>` in the in-app browser (never loops back).
Without the app, the link opens that page in the browser. **Activation**: app-link claims only exist from the NEXT native build (APK/IPA) and
only once the storefront serves the same two files as above with the business app added: in `apple-app-site-association` a
component `{ "/": "/r/*" }` for appID `<APPLE_TEAM_ID>.com.montralift.business` (next to the customer app's entry), and in
`assetlinks.json` the business app's package + fingerprint next to the customer app's. Until then (and on every device without the app) the web
page handles the link.

## Native modules added during integration

| Package | App | Used for |
| --- | --- | --- |
| `expo-clipboard` | both | copy buttons (bank details, WhatsApp link code) via core `CopyButton` / `copyToClipboard` |
| `expo-print` | both | business: printing delivery notes / invoices (backend HTML); customer: the Cabin Studio spec sheet (`window.print()` in the WebView) |
| `expo-file-system`, `expo-sharing` | customer | saving Cabin Studio exports (DXF/SVG/PNG/GLB ≤ 15 MB) and opening the share sheet |

All are pinned `~58.0.0`; they are native, so a new development build is needed after `npm install`.

## Store review (App Store Connect / Google Play)

### Demo sign-in for reviewers

Reviewers cannot receive our WhatsApp code, so the backend has a review login:

1. Pick a number Montra owns (a spare SIM), e.g. `+201000000123`. Sign in with it once in each app
   so the accounts exist: a **customer** account (customer app) and, for the business app, a
   **trader** account created by an admin with that number as its sign-in phone (or a second number).
2. On the API set **both** (otherwise the feature is off):
   ```
   REVIEW_LOGIN_PHONES=+201000000123,+201000000124   # comma-separated E.164
   REVIEW_LOGIN_CODE=246810                           # exactly 6 digits
   ```
   Those numbers never get a WhatsApp/SMS message and accept only that code. The normal limits
   still apply (60 s between codes, 5 per hour, 5 tries per code). Every use is logged as
   `[review-login]`. Remove both variables once the review is approved.
3. In the review notes (App Store Connect → App Review Information → Notes; Play Console →
   App content → App access → "All or some functionality is restricted"), paste:

   > Sign in with the phone number **+20 100 000 0123** (country Egypt, or type it with "+").
   > Tap "Send code on WhatsApp" — no message is sent to this demo number — then enter the code **246810**.
   > Business app: same steps with **+20 100 000 0124** (a demo trader account).
   > Account deletion: Account → حذف الحساب (Delete account). Web page: https://montralift.com/account/delete

### Compliance checklist

| Item | Where |
| --- | --- |
| Account deletion in the app (Apple 5.1.1(v)) | Customer: Account tab → «حذف الحساب». Business: More → Settings → «حذف الحساب». Both use `DeleteAccountForm` (core) → `POST /auth/me/delete`. |
| Account deletion web URL (Google Play "Data safety") | `https://montralift.com/account/delete` |
| Privacy policy URL | `https://montralift.com/privacy` (linked from both sign-in screens and account screens) |
| Export compliance | `ios.config.usesNonExemptEncryption: false` in both `app.config.ts` (HTTPS only) |
| Privacy manifest | `ios.privacyManifests` in both `app.config.ts`; answer App Store "App Privacy" the same way: phone number, name, photos, audio, device ID (+ email for the business app) — linked to the user, app functionality, no tracking |
| Android permissions | camera, photos (picker), microphone (voice notes), notifications; video/audio library, media location and overlays are blocked |
| Icons and splash | Not in the repo yet: see `apps/*/assets/README.md` |

## RTL and languages

- The saved language (or the device language if supported, else Arabic) is applied at startup. Switching to a
  language with the other direction calls `I18nManager.forceRTL` and reloads the app (`expo-updates`
  `reloadAsync`; `DevSettings.reload` in development). A guard prevents reload loops.
- Layouts use `start`/`end` (`marginStart`, `paddingEnd`, `end: 4`…) and never `left`/`right`.
- Adding a language: add `packages/core/src/i18n/common/<code>.ts`, `apps/<app>/i18n/<code>/*.ts`, and register
  them in each app's `i18n/index.ts` (and in `CORE_CATALOGS` in `I18nProvider.tsx`). Missing keys fall back to Arabic;
  the direction is derived from the language code.

## Checks

```bash
npm run check            # syntax + routes + i18n + imports/deps + RTL checks (works without node_modules)
npm run typecheck-lite   # type check of our own code without node_modules (see AGENTS.md)
npm run typecheck        # real tsc in each workspace, after npm install
```

See [AGENTS.md](./AGENTS.md) for file ownership and conventions.
