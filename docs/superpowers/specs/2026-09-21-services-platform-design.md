# Services platform: supply, installation, maintenance

**Date:** 2026-09-21
**Branch:** `feat/services-platform` (worktree `.claude/worktrees/services-platform`)
**Status:** approved in chat 2026-09-21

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
- **Address:** `governorate`, `city`, `street`, `landmark?`, `mapUrl?`.
- **Contact:**
  - `contactName`, `contactPhone`, `altPhone?`, `whatsapp?`.
  - `preferredDate` (DateTime?) and `preferredSlot` (`MORNING` | `AFTERNOON` | `EVENING`, stored as a string?).
- **Inspection fee:**
  - `inspectionFee` (Decimal 19,4). Snapshotted from settings at creation.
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

**Customer endpoints** (JWT, role CUSTOMER):

- `GET  /public/services/config` (public, in its own controller so it can't collide with `/service-requests/:id`): inspection fees per type, deposit percent, emergency phone, and the payment details (the same bank/InstaPay source that `cabin/payment-details` uses).
- `POST /service-requests`: create. Validated DTO. The fee is read server-side from settings and never from the client.
- `GET  /service-requests`: the caller's requests only.
- `GET  /service-requests/:id`: owner only. It returns 404 for anyone else, not 403, so request ids can't be probed.
- `POST /service-requests/:id/receipt`: `{ receiptUrl, reference? }`.
- `POST /service-requests/:id/quote/accept`
- `POST /service-requests/:id/quote/decline`: `{ reason? }`
- `POST /service-requests/:id/deposit-receipt`: `{ receiptUrl, reference? }`
- `POST /service-requests/:id/cancel`

Receipt URLs are validated with the same rule as the order receipt: the DTO extends `SubmitPaymentReceiptDto`.

**Admin endpoints** (ADMIN): `/admin/service-requests`

- `GET` list, with filters for `status`, `type` and `q` (reference, name or phone), paginated.
- `GET :id`
- `PATCH :id/confirm-payment`
- `PATCH :id/reject-receipt` `{ reason }`
- `PATCH :id/schedule` `{ scheduledAt, engineerName, engineerPhone? }`
- `PATCH :id/report` `{ findings, attachmentUrls? }`
- `PUT :id/quote` `{ lines, depositPercent?, validUntil, notes?, contractMonths?, visitsPerMonth? }` publishes or revises the quote.
- `PATCH :id/confirm-deposit`
- `PATCH :id/reject-deposit` `{ reason }`
- `PATCH :id/complete`
- `PATCH :id/cancel` `{ reason }`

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
  3. Address and contact. The name and phone are prefilled from the profile.
  4. Review and pay: the fee, the bank/InstaPay details, receipt upload, then submit.
  - Login is required only on submit. The form state is kept in `sessionStorage` across the login redirect.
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
- Settings: the "الخدمات" tab through the registry.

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
- **Frontends:** `tsc --noEmit` on all three, and lint on the touched files.
- **Browser check:** the home page in light and dark, mobile and desktop; the 3D section; the wizard through to submission; the admin confirm → quote → accept → deposit flow.

## Out of scope

- Automatic scheduling of monthly contract visits. The contract is a quote with months and visits per month.
- Online card payments.
- Assigning a technician to a portal account. The engineer is free text.
- SMS or WhatsApp notifications.
