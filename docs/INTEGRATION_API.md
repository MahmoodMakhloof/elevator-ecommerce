# Montra Integration API (marketplace side)

Machine-to-machine API that lets an external system (Montra ERP) talk to the marketplace without
becoming part of it. Decision: Option 1, federated (`docs/MONTRA_ECOSYSTEM_ARCHITECTURE.md`).

Invariants that this API never breaks:

- The open market stays "reveal contact, Montra is not party to the deal". The ERP creates an RFQ **draft**;
  the buyer publishes it on the marketplace and chooses the offer.
- Customers never see supplier identity in the store flow: the catalogue match returns no supplier, cost or stock.
- Accounts are never merged automatically (ARCH-1). A link exists only after the owner proves control of the
  marketplace account's verified phone with an OTP.
- Prices and trader identities are never put on a webhook.

Base URL: `/api/v1/integration`. Interactive docs: `/api/docs` (tag `integration`).

## 1. Clients, keys and scopes

A super-admin creates an **integration client** in frontend-admin, page `الربط مع ERP` (`/dashboard/integrations`):
name, scopes, optional webhook URL, rate limit (requests per minute, default 120).

- The API key looks like `mtr_<43 chars>`. It is shown **once** at creation or rotation; only its SHA-256 is stored.
- The webhook secret looks like `whsec_<64 hex>`. It is derived from a server master key and the client id, so it is
  shown at creation and on rotation. Rotating the key or the secret invalidates the old one immediately.
- Deactivating a client stops API access and webhook delivery at once.

Send the key on every call:

```
Authorization: Bearer mtr_xxxxxxxx
```

| Scope | Allows |
|---|---|
| `catalog.match` | `POST /catalog/match` |
| `rfq.draft` | `POST /rfq-drafts` |
| `rfq.read` | `GET /rfq-drafts/:id` |
| `link.manage` | `POST /link/start`, `/link/confirm`, `/link/revoke` |

A key gets the least scopes its journey needs. A handler without declared scopes is refused (fail closed).
These routes are never reachable with a user JWT, and the key is never accepted on user routes.

## 2. Endpoints

All bodies are JSON. `POST` endpoints return `200` (not `201`).

### POST /catalog/match  (scope `catalog.match`)

```json
{ "lines": [ { "ref": "line-1", "partNumber": "KM-51 0042", "name": "ماتور باب", "brand": "Otis" } ], "limit": 3 }
```

Up to 50 lines, 1 to 5 candidates per line. Each result has `ref`, and `candidates[]` with the catalogue item
(`itemId`, `slug`, `name`, `brand`, `mpn`), `confidence` (0..1) and `reason`.

Ranking: exact MPN 0.98, exact OEM number 0.90 (a matching brand adds a little, a contradicting brand subtracts
0.15); fuzzy name match is capped at 0.7. Part numbers are compared after normalisation (uppercase, spaces, dashes and
dots removed, Arabic and Latin digits folded). Only active catalogue items are returned.

### POST /link/start  (scope `link.manage`)

```json
{ "phone": "01012345678", "countryCode": "EG", "externalTenantId": "t_1", "externalUserId": "u_9" }
```

Always answers the same generic body, whether or not a marketplace account owns that phone (no account
enumeration). When an eligible account exists (verified login phone, active, not anonymised, not staff) a 6-digit code
is sent to that phone through the usual SMS/WhatsApp channel.

### POST /link/confirm  (scope `link.manage`)

Same body plus `"code": "123456"`. Success: `{ "linked": true, "linkId": "…", "linkedAt": "…", "phoneLast4": "5678" }`.
Any failure (wrong code, expired, no account) returns the same `401 LINK_CODE_INVALID`. The user is notified in the
marketplace and sees the link under **الحساب → التطبيقات المرتبطة**, where they can disconnect it at any time.

### POST /link/revoke  (scope `link.manage`)

`{ "externalTenantId", "externalUserId" }` -> `{ "revoked": true|false }`.

### POST /rfq-drafts  (scope `rfq.draft`)

```json
{
  "externalTenantId": "t_1", "externalUserId": "u_9", "externalRef": "pr_01HV",
  "countryCode": "EG", "city": "القاهرة", "title": "قطع صيانة مصعد",
  "lines": [ { "name": "ماتور باب", "quantity": 2, "partNumber": "KM-51 0042", "brand": "Otis" } ]
}
```

Creates a request in status `DRAFT` for the **linked** user (`403 ACCOUNT_NOT_LINKED` otherwise). A draft is not
dispatched to traders, does not count against the buyer's daily limit, is visible only to its owner, and expires after
14 days if not published. Response:

```json
{ "id": "uuid", "reference": "RQ-…", "status": "DRAFT", "externalRef": "pr_01HV",
  "idempotentReplay": false, "publishUrl": "https://montralift.com/market/requests/<id>" }
```

**Idempotency**: unique on (client, `externalRef`). Repeating the call (retries, timeouts) returns the same draft with
`idempotentReplay: true` and never creates a second one, even under concurrent calls.

The buyer opens `publishUrl`, reviews or edits, and presses **انشر الطلب** (`POST /market/requests/:id/publish`).
Only then does the request go to traders.

### GET /rfq-drafts/:id  (scope `rfq.read`)

Only for requests this client created. Returns status, `expiresAt`, `lineCount`, `currency` and
`offers: { count, minTotal, maxTotal, items[] }`. Each item has `id`, `total`, `currency`, `deliveryDays`, `validUntil`,
`contactRevealed` and `contact`. `contact` is non-null only for an offer the buyer already revealed on the
marketplace (same rule as the site), and never for a Montra-branded offer.

## 3. Webhooks

Configure the URL on the client (https required in production; private, loopback and link-local hosts are refused;
redirects are not followed). Events are written to an outbox **in the same database transaction** as the change, then
delivered by a worker, so an event is never lost and never sent for a rolled-back change.

| Event | When | `data` |
|---|---|---|
| `rfq.published` | the buyer published a draft | `requestId, reference, status, lineCount, expiresAt` |
| `rfq.offer_received` | a trader's offer was created or re-activated | `requestId, offerId, total, currency, coverage{priced,of,full}, deliveryDays` |
| `rfq.closed` | closed or cancelled by the buyer, expired, or a draft expired | `requestId, status, reason, offersCount` |
| `deal.confirmed` | the buyer answered "هل اشتريت؟" with BOUGHT | `requestId, outcome, amount, currency, confirmedAt` |

Known limit: offers entered by an admin through the concierge flow do not emit `rfq.offer_received`.

Envelope (frozen, `version: 1`):

```json
{ "id": "evt_uuid", "type": "rfq.published", "version": 1, "occurredAt": "2026-12-14T10:00:00.000Z",
  "tenantId": "t_1", "subject": { "type": "rfq", "id": "<partRequestId>", "externalRef": "pr_01HV" }, "data": { } }
```

Headers on every delivery:

| Header | Value |
|---|---|
| `X-Montra-Event-Id` | the envelope `id` (use it to deduplicate) |
| `X-Montra-Event-Type` | the event type |
| `X-Montra-Timestamp` | unix seconds at signing |
| `X-Montra-Signature` | `v1=` + hex `HMAC-SHA256(secret, "<timestamp>.<raw body>")` |

Delivery is **at least once**: dedupe on the event id, and reply `2xx` quickly (timeout 8 s). Anything else is retried
with backoff 30 s, 2 min, 10 min, 30 min, 2 h, 6 h, 12 h. After 8 failed attempts the delivery is marked `DEAD`.
Admins see deliveries, errors and a **retry** button on `/dashboard/integrations`.

Verification (Node, any language works the same way):

```js
import { createHmac, timingSafeEqual } from 'node:crypto';

export function verify(secret, headers, rawBody, toleranceSeconds = 300) {
  const ts = Number(headers['x-montra-timestamp']);
  const sig = headers['x-montra-signature'] ?? '';
  if (!Number.isInteger(ts) || Math.abs(Date.now() / 1000 - ts) > toleranceSeconds) return false;
  const mac = createHmac('sha256', secret).update(`${ts}.${rawBody}`, 'utf8').digest('hex');
  const expected = Buffer.from(`v1=${mac}`);
  const given = Buffer.from(sig);
  return expected.length === given.length && timingSafeEqual(expected, given);
}
```

Always verify against the **raw** body bytes, not a re-serialised object.

## 4. Errors

Shape: `{ "statusCode": 4xx, "code": "…", "message": "…" }`.

| HTTP | `code` | Meaning |
|---|---|---|
| 401 | `INVALID_API_KEY` | missing, wrong, or disabled key (same answer for all three) |
| 403 | `INSUFFICIENT_SCOPE` | the key lacks the endpoint's scope |
| 429 | `RATE_LIMITED` | per-client limit or too many bad keys from one IP; see `retryAfter` (seconds) |
| 401 | `LINK_CODE_INVALID` | wrong or expired link code, or no eligible account |
| 403 | `ACCOUNT_NOT_LINKED` | the external user has no active link |
| 400 | `BAD_WEBHOOK_URL` | admin tried to save an unsafe webhook URL |
| 409 | `NOT_A_DRAFT` | the buyer tried to publish something that is not a draft |
| 400 | (validation) | body failed validation; unknown fields are rejected |

## 5. Security notes

- Key comparison is on the SHA-256 hash, in constant time. Failed attempts are rate-limited per IP.
- Every authentication outcome and call is appended to an audit table (`integration_audit_logs`), visible to super-admins.
- Webhook payloads are allow-listed: no trader identity, cost or margin.
- DNS rebinding is mitigated only at delivery time (the URL is checked when saved and again when sent).
- Environment: `INTEGRATION_SECRET_KEY` (32+ chars; master key for webhook secrets, falls back to the JWT secret, **set it in
  production**), `INTEGRATION_ALLOW_PRIVATE_WEBHOOKS=true` (dev only: allow http and private hosts).

## 6. What the ERP must build

See the Stage 3b brief in `docs/MONTRA_PROGRESS.md`.


## Link-code wording (2026-12-14)
`POST /integration/link/start` sends the usual 6-digit code to the account's phone, but marks it as an **ERP link** code: the SMS says (Arabic first) that the code is for linking an external system (Montra ERP) to the account and must not be shared with anyone else; on WhatsApp the approved `montra_otp` template is followed by the same explanation as a short note (best effort, free text only reaches the user inside WhatsApp's service window). Plain sign-in codes are unchanged. Code: `linkSmsText` / `linkNoteText` in `backend/src/auth/otp/sms-provider.ts`, `purpose: 'erp_link'` through `PhoneAuthService.requestCode`.
