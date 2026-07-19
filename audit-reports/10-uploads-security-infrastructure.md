# Module Audit Report: Uploads, Security & Backend Infrastructure

## Executive Summary

The backend has several critical security issues: a hardcoded DAHL API key, CORS allowing null-origin requests with credentials, chat DTO permitting model-role injection, SVG upload acceptance, and LLM output returned unsanitized. Upload endpoints lack Multer-level size/type enforcement, allowing memory-exhaustion DoS. Internal endpoints expose supplier emails and internal prices and can load unbounded data. The global rate limiter is in-memory and not distributed. These issues create paths to account takeover, arbitrary cart manipulation, XSS, and DoS.

## Architecture Review

- **Uploads:** Local disk storage via `multer`; magic-byte validation; Cloudinary dependency exists but unused.
- **Chat:** Dahl LLM integration with tool calling (add_to_cart, etc.).
- **Internal:** Admin-only endpoints for margins/pricing.
- **Security headers:** Helmet configured but weakened.
- **Rate limiting:** In-memory NestJS throttler.

## Business Logic Review

- Upload validation uses MIME magic bytes and allow-list of image types — good.
- Chat tool actions are returned to frontend for execution — implicit trust in LLM.
- Internal margin endpoint loads all historical margin orders.

## Security Review

- Hardcoded DAHL API key fallback.
- CORS null-origin + credentials enabled.
- Chat role injection.
- SVG/image upload without content validation.
- LLM output not sanitized.
- `add_to_cart` tool can be triggered by prompt injection.
- `new Function` used for dynamic import.
- Swagger enabled by default outside production.
- Prisma unique-constraint errors leak DB field names.
- Static `/uploads` served without authentication.

## Performance Review

- Upload endpoint buffers unlimited files in memory before service-level checks.
- Internal margin endpoint unbounded.
- LLM API call has no timeout.

## Database Review

- N/A for this module.

## API Review

- `POST /upload/image`, chat endpoints, internal endpoints.

## Code Quality Review

- `new Function` is a code-smell and RCE risk.
- Error messages leak internal details.
- Cloudinary config is dead code.

## Production Risks

1. Hardcoded API key abused.
2. CSRF-like attacks via null-origin CORS.
3. Prompt injection leading to unauthorized actions.
4. XSS via SVG/LLM output.
5. DoS via large uploads.
6. Information disclosure via errors/internal endpoints.
7. Unauthenticated static file access.

## Discovered Bugs

### Bug 1: Hardcoded DAHL API Key
- **Severity:** Critical
- **Location:** `backend/src/chat/llm/dahl.service.ts:15`
- **Why:** Fallback to a real-looking key if env var unset.
- **Best solution:** Refuse to start if key missing.

### Bug 2: CORS Allows Null Origin with Credentials
- **Severity:** Critical
- **Location:** `backend/src/main.ts:78-107`
- **Why:** `if (!origin) return callback(null, true)` while `credentials: true`.
- **Best solution:** Reject null origin when credentials enabled.

### Bug 3: Chat DTO Permits Model-Role Injection
- **Severity:** Critical
- **Location:** `backend/src/chat/dto/chat-message.dto.ts:7-8`
- **Why:** Clients can submit `role: 'model'` messages.
- **Best solution:** Accept only `role: 'user'` from clients.

### Bug 4: Chat Image Endpoint Accepts SVG
- **Severity:** Critical
- **Location:** `backend/src/chat/chat.controller.ts:33-69`
- **Why:** Only checks `mimetype.startsWith('image/')`; SVG accepted.
- **Best solution:** Reject SVG, validate magic bytes, sanitize output.

### Bug 5: Upload Endpoint Buffers Unlimited Files
- **Severity:** High
- **Location:** `backend/src/upload/upload.controller.ts:22`
- **Why:** `FileInterceptor('file')` with no limits.
- **Best solution:** Add Multer `limits` and `fileFilter`.

### Bug 6: LLM Output Not Sanitized
- **Severity:** High
- **Location:** `backend/src/chat/chat.service.ts:88,104`
- **Why:** Arbitrary LLM text returned directly.
- **Best solution:** Sanitize with `sanitize-html` before returning.

### Bug 7: add_to_cart Tool Triggered Without User Confirmation
- **Severity:** High
- **Location:** `backend/src/chat/tools/chat-tools.service.ts:122-144`
- **Why:** Tool execution decided solely by LLM.
- **Best solution:** Return proposed actions only; require explicit frontend consent.

### Bug 8: pdf.util.ts Uses new Function
- **Severity:** High
- **Location:** `backend/src/common/pdf.util.ts:19-22`
- **Why:** Dynamic import via `new Function`.
- **Best solution:** Use static dynamic import.

### Bug 9: Internal Margin Endpoint Unbounded
- **Severity:** High
- **Location:** `backend/src/internal/internal.service.ts:77-86`
- **Why:** `findMany` with no pagination loads all historical margin orders.
- **Best solution:** Add pagination and date filters.

### Bug 10: Swagger Enabled by Default Outside Production
- **Severity:** High
- **Location:** `backend/src/main.ts:116-118`
- **Why:** `ENABLE_SWAGGER === 'true' || !isProduction`.
- **Best solution:** Opt-in only.

### Bug 11: Upload 500 Responses Leak Filesystem Details
- **Severity:** Medium
- **Location:** `backend/src/upload/upload.service.ts:81`
- **Why:** Raw error message in `InternalServerErrorException`.
- **Best solution:** Log detail server-side; return generic message.

### Bug 12: Helmet CORP Weakened
- **Severity:** Medium
- **Location:** `backend/src/main.ts:19-26`
- **Why:** `crossOriginResourcePolicy: cross-origin` and disabled COEP.
- **Best solution:** Use strict defaults in production.

### Bug 13: Prisma Unique Errors Leak Field Names
- **Severity:** Medium
- **Location:** `backend/src/common/filters/all-exceptions.filter.ts:107-114`
- **Why:** Returns `meta.target` array to client.
- **Best solution:** Map known codes to generic messages.

### Bug 14: No Timeout on LLM API Call
- **Severity:** Medium
- **Location:** `backend/src/chat/llm/dahl.service.ts:96-109`
- **Why:** No `timeout` option on `axios.post`.
- **Best solution:** Add `timeout: 20000`.

### Bug 15: Internal Endpoints Expose Supplier Emails/Internal Prices
- **Severity:** Medium
- **Location:** `backend/src/internal/internal.service.ts:27-30,131-175`
- **Why:** Broad selects on internal models.
- **Best solution:** Return only fields required by UI.

### Bug 16: Static /uploads Served Without Authentication
- **Severity:** Medium
- **Location:** `backend/src/main.ts:160-162`
- **Why:** `app.useStaticAssets` with public prefix.
- **Best solution:** Serve via guarded controller or signed URLs.

### Bug 17: forbidNonWhitelisted: false
- **Severity:** Low
- **Location:** `backend/src/common/configure-app.ts:11-18`
- **Why:** Extra DTO fields silently stripped.
- **Best solution:** Set `true` after DTO audit.

### Bug 18: Cloudinary Configured but Unused
- **Severity:** Medium
- **Location:** `backend/package.json:48`, `backend/.env.example:7-10`
- **Why:** Dependency and env vars present but `UploadService` writes local disk.
- **Best solution:** Implement Cloudinary or remove dependency.

## Recommended Fixes

1. Remove hardcoded DAHL key.
2. Fix CORS null-origin behavior.
3. Restrict chat role to user.
4. Harden upload endpoints with Multer limits/filters.
5. Sanitize LLM output.
6. Make chat actions require explicit consent.
7. Remove `new Function`.
8. Bound internal queries.
9. Harden helmet and Swagger defaults.
10. Serve uploads through guarded controller.

## Priority

- P0: DAHL key, CORS, chat role injection, SVG upload.
- P1: Upload limits, LLM output sanitization, cart tool consent, `new Function`.
- P2: Internal query bounds, error disclosure, Cloudinary cleanup.

## Estimated Fix Time

- Security fixes: 1 week.
- Upload hardening: 2–3 days.
- Chat safety: 2–3 days.

## Confidence Level

High. Findings verified by direct code reads.
