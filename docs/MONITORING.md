# Error reporting (monitoring)

Montra reports errors to any **Sentry-compatible** endpoint (sentry.io, a self-hosted
Sentry, GlitchTip) with a small reporter of its own: plain `fetch` to Sentry's
[envelope endpoint](https://develop.sentry.dev/sdk/envelopes/), no SDK and no new
dependency in the backend, the web apps or the Expo apps.

**Off by default.** Nothing is sent unless a DSN is configured, so local development,
unit tests, the e2e suites and CI never report anything.

## What is reported

| Where | Caught | Wiring |
|---|---|---|
| Backend (NestJS) | every **5xx** the API answers (method, scrubbed URL, safe headers, stack) | `AllExceptionsFilter` → `reportServerError()` |
| | every `Logger.error()` line: open-market scheduler steps, WhatsApp / push / mail failures… | `main.ts` uses `MonitoringLogger` (same levels as before) |
| | unhandled promise rejections, uncaught exceptions (level `fatal`) | `initMonitoring()` in `main.ts` |
| Storefront, trader portal, admin (Next.js) | `window` `error` and `unhandledrejection` | `<MonitoringInit />` in `app/layout.tsx` |
| | errors caught by the route error boundary | `app/error.tsx` (client, admin) → `captureException()` |
| Expo apps (customer, business) | fatal and non-fatal JS errors (React Native `ErrorUtils` global handler, chained: the default handler still runs) | `installMobileMonitoring({ app })` in the root `_layout.tsx` |
| | unhandled promise rejections (release builds, Hermes tracker) | same |
| | render errors: `<AppErrorBoundary>` reports and shows `ErrorState` with a retry instead of a white screen | root `_layout.tsx`, inside `I18nProvider` |

Process behaviour is unchanged: an unhandled rejection still crashes the backend
(after up to 2 s to send the report), uncaught exceptions are only *observed*
(`uncaughtExceptionMonitor`), and a fatal error in the app still reaches React Native's
default handler (after up to 1.5 s).

Not reported (noise): 4xx answers, Axios errors with a 4xx response, aborted requests,
network failures (`Failed to fetch`, `Network Error`), `ResizeObserver loop`, cross-origin
`Script error.`.

## Privacy: what never leaves the server or the device

Every string in an event (exception messages, log lines, tags, extra data, URLs) is
scrubbed before sending:

- **phone numbers** (8–15 digits, `+`, spaces/dashes, Arabic-Indic digits) → `[phone]`;
  WhatsApp chat ids (`2010…@c.us`) too;
- **e-mail addresses** → `[email]`;
- **tokens**: `Bearer …`, JWTs (`eyJ…`), Expo push tokens, and the query parameters
  `token, access_token, refresh_token, t, code, otp, password, secret, sig, signature,
  X-Amz-Signature, X-Amz-Credential, key, sentry_key, phone, mobile, email` → `[Filtered]`;
- **URL fragments** are dropped (Cabin Studio and quote links hand tokens over in `#t=…`);
- object keys matching `password, secret, token, authorization, cookie, session, otp,
  signature, api key, phone, email, code, card, dsn` → `[Filtered]`;
- **request headers**: only `user-agent, content-type, content-length, accept-language,
  x-montra-app, referer (scrubbed), x-request-id`. Never `Authorization` or `Cookie`.
  Request bodies are never sent, and no user identity is attached.

## Server logs

Log lines are scrubbed with the same rules before they are printed, and are JSON (one object
per line) in production (`LOG_FORMAT`). See `docs/OPERATIONS.md` §5.

## Volume

Each process / browser tab / app sends at most **20 events a minute** (backend,
`SENTRY_MAX_EVENTS_PER_MINUTE`) or **5** (web, mobile), and the same event (level, type,
message, top frame) at most once a minute. An `Error` object is reported once even if it
is caught twice. A failed send is dropped silently (reporting it would loop).

## Configuration

| App | Variable | Notes |
|---|---|---|
| Backend | `SENTRY_DSN` | Runtime env (server `.env`). See `backend/.env.example`. |
| | `SENTRY_ENVIRONMENT` | Default `NODE_ENV`. |
| | `SENTRY_RELEASE` | e.g. the deployed git SHA (`GIT_SHA` is used if set). |
| | `SENTRY_SERVER_NAME`, `SENTRY_MAX_EVENTS_PER_MINUTE` | Optional. |
| Web apps | `NEXT_PUBLIC_SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_ENVIRONMENT`, `NEXT_PUBLIC_SENTRY_RELEASE` | **Inlined at build time.** In production they are Docker build args: `deploy.yml` passes the GitHub variable `NEXT_PUBLIC_SENTRY_DSN` (set it per environment: `gh variable set NEXT_PUBLIC_SENTRY_DSN --env production`), the environment (`prod`/`test`) and the commit SHA. Changing the DSN needs a rebuild. |
| Expo apps | `EXPO_PUBLIC_SENTRY_DSN`, `EXPO_PUBLIC_SENTRY_ENVIRONMENT`, `EXPO_PUBLIC_SENTRY_RELEASE` | Inlined at bundle time: set them per profile in `eas.json` `env` (or the EAS environment). Environment defaults to `development` / `production` by `__DEV__`. |

Use one Sentry project per surface (backend, web, mobile) or one project with the `app`
tag (`client`, `trader`, `admin`, `customer`, `business`) to tell them apart. For the web
DSN, add `montralift.com`, `trader.montralift.com` and the admin host to the project's
**Allowed Domains**; browsers send with `Content-Type: text/plain` and the key in the
query string, so there is no CORS preflight.

Stack traces are not symbolicated: the web apps and Expo bundles are minified and no
source maps are uploaded. Function names and file positions still group errors; upload
source maps with `sentry-cli` later if needed.

## Code

The platform-neutral core (DSN parser, PII scrubbing, stack parsing, event and envelope
builder, rate limit, reporter) is one block between `// <sentry-lite-core>` markers,
copied verbatim into:

- `backend/src/monitoring/sentry-lite.ts` (the reference copy)
- `frontend-client/lib/monitoring.ts`, `frontend-trader/lib/monitoring.ts`, `frontend-admin/lib/monitoring.ts`
- `mobile/packages/core/src/monitoring.ts`

Edit the backend copy, then paste the block into the other four.
`backend/src/monitoring/sentry-lite-sync.spec.ts` fails when a copy drifts. Tests:
`sentry-lite.spec.ts` (DSN, scrubbing, stacks, envelope, rate limit, reporter) and
`monitoring.spec.ts` (filter hook, logger, process hooks).

Backend runtime: `backend/src/monitoring/monitoring.ts` (`initMonitoring`,
`reportError`, `reportServerError`, `MonitoringLogger`). Report a handled error from
anywhere with `reportError(err, { tags: { … } })`; on the web, `captureException(err)`
from `@/lib/monitoring`; in the apps, `captureError(err)` from `@montra/core`.

## Checking it works

With a DSN set, from a backend shell:

```bash
node -e "require('./dist/src/monitoring/monitoring').initMonitoring(); require('./dist/src/monitoring/monitoring').reportError(new Error('monitoring test'), { tags: { check: 'manual' } }); setTimeout(() => {}, 3000)"
```

In a browser console on a web app built with the DSN: `setTimeout(() => { throw new Error('monitoring test') })`.
