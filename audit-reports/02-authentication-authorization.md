# Module Audit Report: Authentication & Authorization

## Executive Summary

The authentication layer implements token-version revocation correctly, but authorization is fragile: no global JWT guard, the role guard ignores `isActive`, and several endpoints leak timing information or sensitive tokens. Rate limiting is in-memory only and unsuitable for horizontal scaling. Critical secrets (DAHL API key, password reset tokens) are either hardcoded or stored plaintext.

## Architecture Review

- **Auth mechanism:** JWT bearer tokens signed with `JWT_SECRET`.
- **Revocation:** `tokenVersion` increment on password change/reset invalidates old tokens.
- **Guards:** `JwtAuthGuard` (Passport JWT) and `RolesGuard` (string role matching).
- **Global guards:** Only `ThrottlerGuard` is registered as `APP_GUARD`; JWT auth is opt-in per controller.
- **Rate limiting:** In-memory NestJS throttler; no Redis backend.

## Business Logic Review

- Registration flow creates `CUSTOMER`, `TRADER`, and `CABIN_MANUFACTURER` users.
- Trader/Cabin registration has a race condition on `companySlug` uniqueness.
- Password reset links are logged to stdout and returned in JSON in non-production.
- `BLOCKED` trust status does not prevent login or API access.

## Security Review

- No global JWT guard means a forgotten `@UseGuards(JwtAuthGuard)` exposes an endpoint.
- `RolesGuard` does not verify the user is active.
- CORS allows requests with missing `Origin` header while credentials are enabled.
- Swagger UI is enabled whenever `NODE_ENV !== 'production'`.
- Validation pipe silently strips unknown DTO fields (`forbidNonWhitelisted: false`).
- Password minimum length is 6 characters.

## Performance Review

- `login` performs a bcrypt comparison; timing difference for missing users enables enumeration.
- `forgotPassword` has a timing side channel.
- In-memory rate limiting does not scale horizontally.

## Database Review

- `User.passwordResetToken` is plaintext and `@unique`.
- `User.tokenVersion` is integer; good for revocation.

## API Review

- `POST /auth/login`, `/auth/register`, `/auth/register-trader`, `/auth/forgot-password`, `/auth/reset-password`.
- No logout endpoint.
- No email verification.
- No MFA.

## Code Quality Review

- `CurrentUser` decorator typed as `any`.
- `RegisterTraderDto` allows empty strings.
- Helmet config weakened for development convenience.

## Production Risks

1. Hardcoded DAHL API key fallback.
2. Password reset token leakage via logs/JSON.
3. Missing global auth guard.
4. In-memory throttler under horizontal scaling.
5. BLOCKED users can still authenticate.

## Discovered Bugs

### Bug 1: Hardcoded DAHL API Key
- **Severity:** Critical
- **Location:** `backend/src/chat/llm/dahl.service.ts:15`
- **Why:** Real-looking bearer token is shipped as fallback. If `DAHL_API_KEY` is unset, the app uses a public secret, enabling unauthorized LLM usage and potential data exfiltration.
- **Reproduce:** Deploy with `DAHL_API_KEY` unset; inspect outbound `Authorization` header.
- **Root cause:** `||` fallback to a hardcoded key.
- **Best solution:** Refuse to start if key is missing.
- **Code changes:**
  ```ts
  const key = this.config.get<string>('DAHL_API_KEY');
  if (!key) throw new Error('DAHL_API_KEY is required');
  this.apiKey = key;
  ```

### Bug 2: Password Reset Links Logged to stdout
- **Severity:** Critical
- **Location:** `backend/src/auth/auth.service.ts:354-356`
- **Why:** Full reset URL (containing plaintext token) is logged unconditionally. Production logs are often shipped to aggregators accessible to staff.
- **Reproduce:** Call `POST /auth/forgot-password`; inspect container logs.
- **Root cause:** Dev convenience logging left in production path.
- **Best solution:** Log only in development/test.

### Bug 3: Reset Token Returned in JSON Response Outside Production
- **Severity:** High
- **Location:** `backend/src/auth/auth.service.ts:358-361`
- **Why:** If `NODE_ENV` is misconfigured (e.g., `staging`, `prod`, empty), the API leaks the raw reset credential.
- **Reproduce:** Call forgot-password with `NODE_ENV=staging`; response contains `token` and `resetUrl`.
- **Root cause:** Sensitive data gated only by environment string.
- **Best solution:** Never return reset tokens in HTTP responses.

### Bug 4: Password Reset Tokens Stored Plaintext
- **Severity:** High
- **Location:** `backend/prisma/schema.prisma:227`, `backend/src/auth/auth.service.ts:341-350,364-383`
- **Why:** DB leak exposes all pending reset tokens.
- **Reproduce:** Read `users.passwordResetToken` from backup; call `POST /auth/reset-password`.
- **Root cause:** Single-use secrets not hashed at rest.
- **Best solution:** Store SHA-256 hash; compare against hash.

### Bug 5: In-Memory Rate Limiting Not Distributed
- **Severity:** High
- **Location:** `backend/src/app.module.ts:51-58`
- **Why:** Each instance maintains its own counter. A distributed attacker multiplies the effective limit.
- **Reproduce:** Run login attempts from multiple IPs against a load-balanced deployment.
- **Root cause:** Default in-memory storage.
- **Best solution:** Use Redis-backed throttler and per-endpoint limits.

### Bug 6: JWT Fallback Secret Used When Not in Production
- **Severity:** High
- **Location:** `backend/src/common/config/jwt.config.ts:27-36`
- **Why:** If `JWT_SECRET` is omitted or `NODE_ENV` is not exactly `production`, tokens are signed with a hardcoded, public secret.
- **Reproduce:** Start app without `JWT_SECRET` and `NODE_ENV=staging`; forge an admin token.
- **Root cause:** Dev fallback secret.
- **Best solution:** Refuse to start if secret is missing or < 32 chars regardless of environment.

### Bug 7: CORS Allows Missing Origin with Credentials
- **Severity:** Critical
- **Location:** `backend/src/main.ts:78-107`
- **Why:** `credentials: true` plus whitelisting missing `Origin` weakens cross-origin policy.
- **Reproduce:** `curl` with `Authorization: Bearer <token>` and no Origin header; request accepted.
- **Root cause:** Null origin treated as trusted.
- **Best solution:** Reject null origin when credentials are enabled; route server-to-server calls through API-key gateway.

### Bug 8: No Global JWT Guard
- **Severity:** High
- **Location:** `backend/src/app.module.ts:98-103`, `backend/src/common/guards/jwt-auth.guard.ts`, `backend/src/common/guards/roles.guard.ts`
- **Why:** Only `ThrottlerGuard` is global. A controller that forgets `@UseGuards(JwtAuthGuard)` is public.
- **Reproduce:** Inspect any controller missing the guard.
- **Root cause:** No `APP_GUARD` for JWT.
- **Best solution:** Register `JwtAuthGuard` globally and add `@Public()` decorator for public routes.

### Bug 9: RolesGuard Does Not Check isActive
- **Severity:** High
- **Location:** `backend/src/common/guards/roles.guard.ts:17-18`
- **Why:** A deactivated user's token can still access role-protected endpoints.
- **Reproduce:** Deactivate a user in DB; their token still works.
- **Root cause:** `JwtStrategy.validate` checks `isActive`, but `RolesGuard` is sometimes used without `JwtAuthGuard`.
- **Best solution:** Ensure every auth path validates user existence and active status.

### Bug 10: Trader/Cabin Registration Race on companySlug
- **Severity:** Medium
- **Location:** `backend/src/auth/auth.service.ts:81-88,155-158`
- **Why:** Check-then-create race; concurrent registrations with same companyName can collide. P2002 is not caught for `TraderProfile`, exposing raw 500.
- **Reproduce:** Send two simultaneous `POST /auth/register-trader` with same `companyName`.
- **Root cause:** Non-atomic uniqueness check.
- **Best solution:** Catch P2002 and map to `ConflictException` for slug collisions.

### Bug 11: Login Timing User Enumeration
- **Severity:** Medium
- **Location:** `backend/src/auth/auth.service.ts:211-227`
- **Why:** For non-existent emails, `bcrypt.compare` is skipped, so response is faster.
- **Reproduce:** Time login for random vs known emails.
- **Root cause:** Different code path for missing users.
- **Best solution:** Run dummy `bcrypt.compare` even when user is missing.

### Bug 12: Multiple Valid Reset Tokens
- **Severity:** Medium
- **Location:** `backend/src/auth/auth.service.ts:341-350`
- **Why:** Issuing a new token does not invalidate the previous one.
- **Reproduce:** Request reset twice; use first token; both succeed.
- **Root cause:** No invalidation on new request.
- **Best solution:** Clear existing token before creating new one.

### Bug 13: Helmet Defaults Weakened
- **Severity:** Medium
- **Location:** `backend/src/main.ts:19-26`
- **Why:** `crossOriginResourcePolicy: cross-origin` and disabled `crossOriginEmbedderPolicy` reduce protections.
- **Reproduce:** Inspect response headers.
- **Root cause:** Dev-friendly config applied globally.
- **Best solution:** Use strict defaults in production.

### Bug 14: Swagger Enabled by Default Outside Production
- **Severity:** High
- **Location:** `backend/src/main.ts:116-118`
- **Why:** Staging/misconfigured deployments expose full API schema.
- **Reproduce:** Start with `NODE_ENV=staging`; visit `/api-docs`.
- **Root cause:** Negative check enables Swagger by default.
- **Best solution:** Default off; require `ENABLE_SWAGGER=true`.

### Bug 15: Validation Pipe Silently Strips Unknown Fields
- **Severity:** Medium
- **Location:** `backend/src/common/configure-app.ts:11-18`
- **Why:** Extra DTO fields are removed silently, hiding mass-assignment probes.
- **Root cause:** `forbidNonWhitelisted: false`.
- **Best solution:** Set `forbidNonWhitelisted: true` after DTO audit.

### Bug 16: Password Minimum Length 6
- **Severity:** Low
- **Location:** `backend/src/auth/dto/register.dto.ts:15`, `register-trader.dto.ts:15`, etc.
- **Why:** Below OWASP/NIST guidance.
- **Best solution:** Enforce `@MinLength(8)`.

### Bug 17: RegisterTraderDto Allows Empty Strings
- **Severity:** Low
- **Location:** `backend/src/auth/dto/register-trader.dto.ts:4-24`
- **Why:** `@IsString()` accepts `""`.
- **Best solution:** Add `@IsNotEmpty()`.

## Recommended Fixes

1. Remove hardcoded DAHL key; require env secrets.
2. Hash password reset tokens.
3. Never log or return reset tokens.
4. Add global JWT guard + `@Public()` decorator.
5. Fix CORS null-origin behavior.
6. Switch rate limiting to Redis.
7. Refuse JWT fallback secret in all environments.
8. Harden helmet and Swagger defaults.
9. Add login/forgot-password timing mitigation.
10. Enforce stronger password policy.

## Priority

- P0: DAHL key, reset token leaks, CORS, global JWT guard.
- P1: Redis throttler, token hashing, Swagger/helmet.
- P2: Password policy, DTO validation strictness.

## Estimated Fix Time

- Auth hardening: 1 week.
- Rate limiting + CORS: 2–3 days.
- DTO/password policy: 1–2 days.

## Confidence Level

High. Findings confirmed by direct code inspection.
