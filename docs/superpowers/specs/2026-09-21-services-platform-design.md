# Services platform: supply, installation, maintenance

**Date:** 2026-09-21
**Branch:** `feat/services-platform` (worktree `.claude/worktrees/services-platform`)
**Status:** approved in chat 2026-09-21; extended 2026-09-22 by
`docs/superpowers/plans/2026-09-22-service-coverage.md` (governorate coverage
and per-governorate inspection pricing) — this section of the doc reflects
what actually shipped, see "Update 2026-09-22" below and the callouts inline.

## Goal

Montra is a parts store today. The business also installs and maintains
elevators, and every installation or maintenance job starts with a paid
on-site inspection. The site must become one platform that covers all three:
**supply, installation, maintenance**.

Two deliverables:

1. A service-booking subsystem. A customer books an inspection, pays by
   uploading a transfer receipt, gets an inspection report and an online
   quote, accepts it, and pays a deposit. That deposit starts the work.
2. A decluttered home page that puts installation and maintenance next to the
   store, with an interactive 3D cabin section.

## Decisions (from the user)

| Question | Decision |
|---|---|
| What happens after the inspection | The report and the quote go online. The customer accepts on the platform and pays the deposit by receipt. |
| Inspection fee | Priced per service type. Every fee is an admin setting. |
| Fee when the customer goes ahead | The inspection fee is deducted from the job total. |
| Service types | New installation, repair visit, periodic maintenance contract, modernization. |

## 1. Domain model

One aggregate, `ServiceRequest`, covers all four types. The four types follow
the same lifecycle, so they share one state machine instead of four modules.

### Enums

```prisma
enum ServiceType {
  NEW_INSTALLATION
  REPAIR
  MAINTENANCE_CONTRACT
  MODERNIZATION
}

enum ServiceRequestStatus {
  PENDING_PAYMENT      // created; inspection fee not yet paid
  RECEIPT_SUBMITTED    // customer uploaded the inspection-fee receipt
  PAID                 // admin confirmed the money arrived
  SCHEDULED            // admin set the visit date and the engineer
  INSPECTED            // admin recorded the inspection report
  QUOTED               // admin published a quote
  ACCEPTED             // customer accepted; deposit due
  DECLINED             // customer declined the quote (terminal)
  IN_PROGRESS          // admin confirmed the deposit; work started
  COMPLETED            // terminal
  CANCELLED            // terminal
}

enum ServiceDepositStatus {
  NOT_DUE
  PENDING
  RECEIPT_SUBMITTED
  CONFIRMED
}
```

### `ServiceRequest` (`service_requests`)

- **Identity:** `id` (uuid), `referenceCode` (unique, human readable, e.g. `SRV-7K3Q9A`), `customerId` → User, `type`, `status`.
- **Elevator:**
  - Always: `buildingType` (residential/commercial/medical/other, stored as a string), `floors` (int), `stops` (int?).
  - When known: `capacityKg` (int?), `doorType` (string?), `existingBrand` (string?).
  - `problemDescription` (Text?).
  - `photoUrls` (Json, an array of public image URLs uploaded through `/upload/image`).
- **Address:** `sectionId` → `Section` (the governorate; single source of truth, shared with orders/shipping — see "Governorate coverage" below), `governorate` (the section's Arabic name, snapshotted at creation so the request's own display text never moves if the section is renamed), `city`, `street`, `landmark?`, `mapUrl?`.
- **Contact:**
  - `contactName`, `contactPhone`, `altPhone?`, `whatsapp?`.
  - `preferredDate` (DateTime?) and `preferredSlot` (`MORNING` | `AFTERNOON` | `EVENING`, stored as a string?).
- **Inspection fee:**
  - `inspectionFee` (Decimal 19,4). Snapshotted at creation — resolved per governorate through `ServiceCoverageService.resolveFee(sectionId, type)`, not read from settings directly (see "Governorate coverage" below).
  - `receiptUrl?`, `receiptReference?`, `receiptAt?`, `receiptRejectedReason?`.
  - `paidAt?`, `paidConfirmedById?`.
- **Schedule:** `scheduledAt?`, `engineerName?`, `engineerPhone?`.
- **Report:** `reportFindings` (Text?), `reportAttachmentUrls` (Json?), `inspectedAt?`.
- **Deposit:**
  - `depositStatus` (default `NOT_DUE`), `depositAmount?` (Decimal).
  - `depositReceiptUrl?`, `depositReference?`, `depositReceiptAt?`, `depositRejectedReason?`.
  - `depositConfirmedAt?`, `depositConfirmedById?`.
- **Lifecycle:** `cancelReason?`, `cancelledAt?`, `completedAt?`, `createdAt`, `updatedAt`.
- **Indexes:** `customerId`, `status`, `type`.

### `ServiceQuote` (`service_quotes`, one-to-one with `ServiceRequest`, unique `requestId`)

- **Lines:** `lines` (Json array of `{ description, quantity, unitPrice }`).
- **Totals:**
  - `subtotal` is the sum of the lines.
  - `inspectionCredit` = `min(inspectionFee, subtotal)`.
  - `total` = `subtotal − inspectionCredit`, floored at 0.
- **Deposit:**
  - `depositPercent` is snapshotted from settings. The admin can override it on each quote.
  - `depositAmount` = `round(total × percent / 100, 2)`.
- **Terms:** `validUntil` (DateTime) and `notes` (Text?).
- **Maintenance contracts only:** `contractMonths` (int?) and `visitsPerMonth` (int?).
- **Response:** `acceptedAt?`, `declinedAt?`, `declineReason?`.
- **Timestamps:** `createdAt`, `updatedAt`.

All money is Decimal and computed in one pure function, `computeServiceQuote(lines, inspectionFee, depositPercent)`. It has its own unit tests.

## 2. State machine

`service-request.state.ts` exports `assertTransition(from, to)` with an
explicit allow-list, so no transition is implicit.

| From | Action | Actor | To |
|---|---|---|---|
| — | create | customer | PENDING_PAYMENT |
| PENDING_PAYMENT | submit receipt | customer (owner) | RECEIPT_SUBMITTED |
| RECEIPT_SUBMITTED | confirm payment | admin | PAID |
| RECEIPT_SUBMITTED | reject receipt (reason) | admin | PENDING_PAYMENT |
| PAID | schedule (date, engineer) | admin | SCHEDULED |
| SCHEDULED | reschedule | admin | SCHEDULED |
| SCHEDULED | record report | admin | INSPECTED |
| INSPECTED | publish quote | admin | QUOTED |
| QUOTED | revise quote | admin | QUOTED |
| QUOTED | accept | customer | ACCEPTED (deposit → PENDING) |
| QUOTED | decline (reason) | customer | DECLINED |
| ACCEPTED | submit deposit receipt | customer | ACCEPTED (deposit → RECEIPT_SUBMITTED) |
| ACCEPTED | reject deposit receipt | admin | ACCEPTED (deposit → PENDING) |
| ACCEPTED | confirm deposit | admin | IN_PROGRESS (deposit → CONFIRMED) |
| IN_PROGRESS | complete | admin | COMPLETED |
| PENDING_PAYMENT, RECEIPT_SUBMITTED | cancel | customer or admin | CANCELLED |
| PAID … ACCEPTED | cancel (reason) | admin | CANCELLED |

**Rules:**

- The customer cannot accept an expired quote (`validUntil < now`). The admin revises it instead.
- A zero-total quote, where the credit covers everything, skips the deposit. Accepting it goes straight to `IN_PROGRESS` with deposit `CONFIRMED` at amount 0.
- Every status write uses a conditional `updateMany({ where: { id, status: from } })` and checks `count === 1`. That rejects double clicks and races (the same pattern as the order deposit fix).
- Refunds of cancelled paid inspections stay offline. The admin notes it in `cancelReason`.

## 3. Backend module: `backend/src/service-requests/`

**Customer endpoints** (JWT, role CUSTOMER, except the two marked public):

- `GET  /public/services/config` — **public, anonymous.** In its own controller (`ServicesConfigController`) so it can't collide with `/service-requests/:id`: the default inspection fee per type (from settings, used as the fee input's placeholder in the admin coverage screen), the per-type minimum fee across all served governorates (`ServiceCoverageService.minFees()`, what the storefront shows as "starting from" before the customer has picked a governorate), the deposit percent, and the emergency phone. **No payment details here** — see the payment-details note below.
- `GET  /public/services/coverage?type=<ServiceType>` — **public, anonymous.** The governorates Montra actually serves for that service type, each with its resolved fee (the governorate's own override, or the settings default). A governorate with no enabled coverage row, or whose `Section.isActive` is false, is simply absent from the response — never returned disabled. This is what the storefront booking wizard's governorate dropdown is built from.
- `POST /service-requests`: create. Validated DTO carries `sectionId` (not a free-text governorate). The server resolves the fee via `ServiceCoverageService.resolveFee(sectionId, type)` and rejects with 400 if that governorate/type combination has no enabled coverage — the fee is never read from the client, and a client-sent governorate string is ignored in favour of the section's own Arabic name.
- `GET  /service-requests`: the caller's requests only.
- `GET  /service-requests/:id`: owner only. It returns 404 for anyone else, not 403, so request ids can't be probed.
- `POST /service-requests/:id/receipt`: `{ receiptUrl, reference? }`.
- `GET  /service-requests/payment-details` — **JWT required, deliberately not public.** The bank/InstaPay details for paying the inspection fee or deposit, same shape and source (`PLATFORM_BANK_DETAILS`) as `cabin/payment-details`. Kept behind login on the same precedent as the cabin deposit flow: anonymous exposure lets a phishing clone scrape real payment details without ever creating an account.
- `POST /service-requests/:id/quote/accept`
- `POST /service-requests/:id/quote/decline`: `{ reason? }`
- `POST /service-requests/:id/deposit-receipt`: `{ receiptUrl, reference? }`
- `POST /service-requests/:id/cancel`

Receipt URLs are validated with the same rule as the order receipt: the DTO extends `SubmitPaymentReceiptDto`.

**Admin endpoints** (ADMIN): `/admin/service-requests`

- `GET` list, with filters for `status`, `type` and `q` (reference, name or phone), paginated.
- `GET :id`
- `GET action-count`: how many requests need a human right now (receipt or deposit `RECEIPT_SUBMITTED`) — drives the sidebar badge.
- `PATCH :id/confirm-payment`
- `PATCH :id/reject-receipt` `{ reason }`
- `PATCH :id/schedule` `{ scheduledAt, engineerName, engineerPhone? }`
- `PATCH :id/report` `{ findings, attachmentUrls? }`
- `PUT :id/quote` `{ lines, depositPercent?, validUntil, notes?, contractMonths?, visitsPerMonth? }` publishes or revises the quote.
- `PATCH :id/confirm-deposit`
- `PATCH :id/reject-deposit` `{ reason }`
- `PATCH :id/complete`
- `PATCH :id/cancel` `{ reason }`
- `GET  coverage`: every active section × all four service types, for the coverage grid (`ServiceCoverageService.listAdmin()`).
- `PUT  coverage` `{ entries: [{ sectionId, type, isEnabled, inspectionFee? }] }`: bulk upsert, one transaction.
- `PATCH coverage/orders` `{ sectionId, ordersEnabled }`: toggles whether Montra ships parts orders to that governorate — see "Governorate coverage" below; unrelated to whether a service type is served there.

**Notifications** go through the existing `NotificationsService`:

- An admin notification (userId null) when a request is created, when an inspection receipt is submitted, when a quote is accepted or declined, and when a deposit receipt is submitted.
- A customer notification on every admin transition, with a link to `/service-requests/:id`.
- New `NotificationType` values: `SERVICE_REQUEST_CREATED` and `SERVICE_REQUEST_UPDATED`.

## 4. Settings

Add the tab `services` ("الخدمات") to `SettingTabId` and `SETTING_TABS`, plus these registry entries. All are `store: "system"`, type `number` unless noted, and `isPublic: true`:

| Key | Default |
|---|---|
| `services.feeNewInstallation` | 1500 |
| `services.feeRepair` | 500 |
| `services.feeMaintenanceContract` | 750 |
| `services.feeModernization` | 1000 |
| `services.depositPercent` | 30 |
| `services.emergencyPhone` (phone) | "" (falls back to `contact.phonePrimary`) |

The storefront's `SiteConfig` gains a `services` group. The admin settings page gains the tab through the existing `RegistrySettingsTab`.

**2026-09-22 update:** these settings fees are now defaults only. The fee actually
charged for a booking is resolved per governorate — see "Governorate coverage"
below. `services.feeX` is what `ServiceCoverageService.resolveFee` falls back
to when a governorate has no fee override, and what the admin coverage
screen's fee input shows as its placeholder.

## 4a. Governorate coverage and per-governorate pricing (added 2026-09-22)

Governorates already exist as the `Section` model (27 seeded, country EG) and
already drive order shipping rates. This reuses them as the single source of
truth for where the services platform operates, instead of inventing a
second geography list.

### Schema

```prisma
model ServiceCoverage {
  id            String      @id @default(uuid())
  sectionId     String
  section       Section     @relation(fields: [sectionId], references: [id], onDelete: Cascade)
  type          ServiceType
  isEnabled     Boolean     @default(true)
  /// Null means "use the default fee from settings for this service type".
  inspectionFee Decimal?    @db.Decimal(19, 4)
  createdAt     DateTime    @default(now())
  updatedAt     DateTime    @updatedAt

  @@unique([sectionId, type])
}
```

`Section` gains `ordersEnabled Boolean @default(true)` — see below. A missing
`ServiceCoverage` row means "not served"; there is no implicit default.
Production deploys don't run `prisma/seed.ts`, so a second migration
(`20260922130000_...`) backfills one enabled, null-fee row for every existing
section × `ServiceType` idempotently (`WHERE NOT EXISTS`), so a first deploy
doesn't reject bookings for every governorate before the admin has touched
the coverage screen.

### Fee resolution — always server-side, always per governorate

`ServiceCoverageService.resolveFee(sectionId, type)`:

1. Look up the `ServiceCoverage` row for `(sectionId, type)`.
2. If it doesn't exist, `isEnabled` is false, or the section's own
   `isActive` is false → throw 400. This governorate is not served for this
   service type. **It never silently falls back to the global default in
   this case** — a missing row is a hard "no", not "use the default price".
3. Otherwise the fee is `row.inspectionFee ?? settings.services.feeX` (the
   governorate's own override if set, else the settings default for that
   type).

The client never sends a fee or a governorate name — only a `sectionId`.
`ServiceRequestsService.create()` resolves the fee and the section's Arabic
name server-side and snapshots both onto the request.

`ServiceCoverageService.minFees()` returns, per type, the lowest resolved fee
across every enabled+active governorate (or `null` if a type has no coverage
anywhere) — this is what `/public/services/config` exposes as the
"starting from" price before the customer has chosen a governorate.

### Coverage gating for booking (customer-visible)

`GET /public/services/coverage?type=X` returns only served governorates —
`ServiceCoverageService.listPublic(type)`, filtered to `isEnabled: true` and
`section.isActive: true`, sorted by Arabic name. A governorate that isn't
served **disappears from the list entirely** rather than appearing disabled;
the storefront's governorate `<Select>` is built directly from this
response. Underneath it, a "محافظتي مش موجودة في قائمة الحجز" line links to
the emergency phone for a governorate that genuinely isn't covered yet.

A resumed booking draft (`sessionStorage`, across the login redirect) can
point at a `sectionId` the admin has since disabled. `BookServiceContent`
derives an explicit fee state (loading / error / unavailable / ready) from
the coverage fetch and never lets `PaymentDetailsCard` render a bare
`fee ?? 0` — step 4 shows a loading skeleton, or "this governorate is no
longer available, pick another one" with a way back to step 3, instead of a
free (0 EGP) inspection.

### `ordersEnabled` gating for parts orders (separate flag, separate concern)

Whether a governorate is open for **parts orders** (the marketplace, not the
services platform) is `Section.ordersEnabled`, independent of any
`ServiceCoverage` row — a governorate can be open for installation and
closed for parts shipping, or vice versa.

- `SectionsService` / `SectionsController` expose and filter on
  `ordersEnabled` (`GET /sections?ordersEnabled=true` for checkout).
- `OrdersService.create()` (the item-based/parts path) rejects with 400 when
  `destinationSectionId` is unresolved (no section id, and no name-match
  against `shippingAddress.governorate`) — this never silently falls
  through to free shipping — and again when the resolved section has
  `ordersEnabled === false`. `estimateShippingCost` applies the same guard.
- The storefront checkout page fetches sections with `ordersEnabled=true`
  and filters client-side as a second gate; the server check above is the
  real boundary — the client-side filter is defense in depth only.

### Admin: coverage screen (`frontend-admin`, `/dashboard/service-coverage`)

A `CoverageTable`: one row per active governorate, one column per service
type (a toggle plus an optional fee input — empty means "use the default"),
plus an `ordersEnabled` toggle column. Column-header actions bulk-toggle a
whole column (respecting the active search filter). Saves are a single bulk
`PUT coverage` call with only the changed `(sectionId, type)` entries.

### Testing added for this slice

- `service-coverage.service.spec.ts`: `resolveFee` (override vs default vs
  not-served), `minFees`, `listPublic` filtering, `listAdmin` shape,
  `upsertAdmin` validation.
- `service-requests.e2e-spec.ts`: public config/coverage without a token,
  disabled governorate hidden from `listPublic`, booking into an
  uncovered governorate/type rejected, payment-details requires login, the
  request snapshots the governorate's fee override (not the settings
  default).
- `orders.e2e-spec.ts`: ordering into an `ordersEnabled: false` governorate
  rejected with stock untouched, ordering into an enabled one still
  succeeds, an unresolved destination section never falls through to free
  shipping.

## 5. Storefront (`frontend-client`)

**New pages** (Egyptian professional Arabic, RTL, Montra tokens, light and dark):

- `/services`: a hub with three pillars. Supply links to `/items` and cabins. Installation and maintenance link to their pages.
- `/services/installation`: server shell with metadata and `Service` JSON-LD.
  - Content: who it is for, the four steps (inspection → report and quote → installation → handover and warranty), what the inspection covers, the fee from settings, and FAQ.
  - CTA: `/services/book?type=NEW_INSTALLATION`.
- `/services/maintenance`: the same shell. Three cards (repair, contract, modernization), each with its fee, the emergency call CTA, and a link to `/guides`.
- `/services/book`: a four-step wizard.
  1. Service type.
  2. Elevator details, with photo upload.
  3. Address and contact. The name and phone are prefilled from the profile. The governorate is a `<Select>` fed by `GET /public/services/coverage?type=X` (2026-09-22) — a governorate the admin hasn't enabled for this service type never appears, with a "محافظتي مش موجودة في القائمة" line under the field pointing at the emergency phone.
  4. Review and pay: the fee (resolved per governorate, never the flat settings default), the bank/InstaPay details (behind login — see below), receipt upload, then submit. (2026-09-22) The fee is rendered from an explicit loading/error/unavailable/ready state derived from the coverage fetch, never a bare `fee ?? 0` — a resumed draft whose governorate the admin has since closed shows "this governorate is no longer available" instead of a free inspection.
  - Login is required only on submit *and* to see the payment details (`GET /service-requests/payment-details` requires a JWT, on the same precedent as the cabin deposit flow — anonymous exposure lets a phishing clone scrape real payment details). The form state is kept in `sessionStorage` across the login redirect.
  - Submit creates the request and, if a receipt was attached, submits it in the same flow. The customer may also pay later from the request page.
- `/service-requests`: the customer's list, with status badges.
- `/service-requests/[id]`: a status timeline plus a card for whatever the current step needs:
  - pay or re-upload the receipt, including the rejection reason;
  - the schedule;
  - the report;
  - the quote table (subtotal, inspection credit, total, deposit) with accept and decline;
  - deposit receipt upload.

**Navigation:**

- The header gets a "خدماتنا" group linking to supply, installation and maintenance.
- The user menu gets "طلبات الخدمة".
- The mobile groups and the footer mirror this.
- The sitemap adds `/services`, `/services/installation` and `/services/maintenance`.

## 6. Home page

`HomeContent.tsx` is about 1000 lines of inline sections. The sections become one component per file under `components/home/sections/`, in this final order:

1. `HeroBannerSlider`, unchanged. It renders only when there are banners.
2. **Hero**, shortened. The headline becomes "توريد · تركيب · صيانة", with the search box and three pillar cards (supply, installation, maintenance).
3. **Categories**, unchanged.
4. **Installation**: the four steps, the inspection fee from `useSiteConfig().services`, and a "احجز معاينة" CTA.
5. **Cabin 3D**: a live three.js cabin in a dedicated lightweight component, `HomeCabinShowcase`. It uses the studio's lighting and environment setup. `Cabin3DView` is not reused because it is bound to the design store and the full catalog fetch.
   - It auto-rotates and can be dragged.
   - Preset chips (three finishes) swap the wall, floor and lighting materials instantly.
   - CTA to `/design-cabin`.
   - It loads through `next/dynamic` (no SSR) and mounts only when it scrolls into view (IntersectionObserver). A static poster shows until then.
   - `prefers-reduced-motion` disables the auto-rotation.
6. **Maintenance**: three cards (repair, contract, modernization) with fees, the emergency call CTA, and a link to the guides.
7. **Most requested parts**: `ProductGrid`, unchanged.
8. **Final CTA**, slim: book an inspection, or WhatsApp.

**Removed:** How it works, Trusted suppliers, Why Montra, and the BOM block. Removing Trusted suppliers also enforces the "customers never see suppliers" invariant. `app/page.tsx` stops fetching `/traders`.

## 7. Admin (`frontend-admin`)

- Sidebar entry "طلبات الخدمة", with a badge for the count needing action (`RECEIPT_SUBMITTED` plus deposit `RECEIPT_SUBMITTED`).
- `/dashboard/service-requests`: a table with status and type filters and search.
- `/dashboard/service-requests/[id]`:
  - The customer, elevator, address and contact details.
  - Receipts, opened through the authenticated `/files/receipts` route.
  - One action panel per current status: confirm or reject payment, the schedule form, the report form with attachments, the quote builder (editable lines, live totals from the same formula, and contract fields when the type is `MAINTENANCE_CONTRACT`), confirm or reject the deposit, complete, and cancel.
- `/dashboard/service-coverage` (added 2026-09-22): the `CoverageTable` — one row per active governorate, one enable-toggle + optional fee override per service type, plus an `ordersEnabled` toggle for parts orders. Column-header bulk actions; a single `PUT coverage` call saves only the changed entries. See "Governorate coverage" above.
- Settings: the "الخدمات" tab through the registry (default fees only — the per-governorate override lives in the coverage screen, not here).

## 8. Testing

- **Unit:**
  - `computeServiceQuote`: credit, flooring at 0, rounding, deposit.
  - `assertTransition`: every allowed and forbidden edge.
  - The service methods, with a mocked Prisma, including the race guard (`count === 0` throws a conflict).
- **e2e** (real MySQL):
  - The full happy path.
  - The receipt rejection loop.
  - An expired quote cannot be accepted.
  - Customer B cannot read or act on customer A's request (404).
  - A non-admin gets 403 on the admin routes.
  - The fee comes from the settings, not the client.
  - (2026-09-22) `service-coverage.service.spec.ts`: fee resolution (override vs default vs not-served throws), `minFees`, `listPublic`/`listAdmin` shapes, `upsertAdmin` validation. `orders.service.spec.ts`: the `ordersEnabled` guard and the unresolved-destination rejection.
  - (2026-09-22) e2e: coverage/config exposed without a token; a disabled governorate hidden from `listPublic` and rejected at booking; payment-details requires login; the request snapshots the governorate's fee override, not the settings default; ordering into an `ordersEnabled: false` governorate rejected with stock untouched, an enabled one still succeeds, and an unresolved destination never falls through to free shipping.
- **Frontends:** `tsc --noEmit` on all three, and lint on the touched files.
- **Browser check:** the home page in light and dark, mobile and desktop; the 3D section; the wizard through to submission; the admin confirm → quote → accept → deposit flow. (2026-09-22) the admin coverage screen (toggle a governorate off, set a custom fee, save); the booking wizard with a closed governorate absent from the list and a covered one pricing correctly; checkout with a closed governorate absent.

## Out of scope

- Automatic scheduling of monthly contract visits. The contract is a quote with months and visits per month.
- Online card payments.
- Assigning a technician to a portal account. The engineer is free text.
- SMS or WhatsApp notifications.
