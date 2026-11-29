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
| `EAS_PROJECT_ID` | placeholder | Read by `app.config.ts` into `extra.eas.projectId` and the updates URL. |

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
npm run check            # syntax check of every .ts/.tsx (works without node_modules)
npm run typecheck-lite   # type check of our own code without node_modules (see AGENTS.md)
npm run typecheck        # real tsc in each workspace, after npm install
```

See [AGENTS.md](./AGENTS.md) for file ownership and conventions.
