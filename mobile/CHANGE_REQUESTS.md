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

## foundation — trader portal: link a phone in settings
- File(s): frontend-trader settings page
- Change: a "phone for the mobile app" field using `POST /auth/otp/request` + `POST /auth/otp/link`.
- Why: lets email-only traders enable phone sign-in themselves (no web UI calls `/auth/otp/link` yet).

## foundation — backend: do not create customer accounts from the business app
- File(s): backend/src/auth/phone-auth.service.ts (`verify`)
- Change: optional `audience: 'business'` on `/auth/otp/verify` that refuses to create a new user (401/404 with a clear message).
- Why: an unknown number signing into the business app currently creates a CUSTOMER account and lands on
  the "this app is for traders" screen.

## foundation — backend: token renewal for app clients
- File(s): backend/src/common/interceptors/session-refresh.interceptor.ts
- Change: for Bearer callers with `X-Montra-Client: *-app`, return a renewed token in a response header
  (e.g. `X-Session-Token`) when past half-life; core's http client would store it.
- Why: app tokens are never renewed (only cookies are), so app users are signed out when `JWT_EXPIRE` (default 30d) elapses; the app then shows sign-in again.
