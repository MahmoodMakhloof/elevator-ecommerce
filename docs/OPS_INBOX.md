# Admin operations inbox (صندوق «تحتاج إجراء»)

The admin home box «تحتاج إجراء» lists every queue waiting on a person, each with a count and
how long the oldest row has waited (amber after 24 hours).

- Endpoint: `GET /admin/ops-inbox` (ADMIN only), `backend/src/admin/ops-inbox.service.ts`.
  Returns `{ generatedAt, items: [{ key, group, count, oldestAt, oldestAgeHours }] }`.
  A source whose query fails is left out (and logged) so one bad table never blanks the box.
- Labels, links, order and icons: `frontend-admin/lib/dashboard/needs-action.ts`. The box is
  `frontend-admin/components/dashboard/NeedsActionPanel.tsx`, the first thing on the home page:
  queues with something waiting are cards (late ones first), the clear ones a compact list under them.
- The side menu shows the same counts beside the pages they belong to, also while a group is folded
  (`frontend-admin/lib/nav/waiting.ts`).
- Adding a queue: add a row to `OPS_INBOX_SOURCES` (backend), a `NeedsActionSource` (label + href)
  and an icon (admin). The unit tests fail if a key is duplicated or missing a link.

## Sources

| Group | Key | Waiting means | Aged by | Page |
|---|---|---|---|---|
| Receipts | `orderDeposits` | order `depositStatus = RECEIPT_SUBMITTED`, not cancelled/delivered | `paymentReceiptAt` | `/dashboard/order-deposits` |
| Receipts | `cabinDeposits` | cabin order `depositStatus = RECEIPT_SUBMITTED` | `depositReceiptAt` | `/dashboard/cabin-orders/deposits` |
| Receipts | `commissionPayments` | bank-transfer payment `PENDING_REVIEW` | `createdAt` | `/dashboard/commissions/payments` |
| Receipts | `tenderPayments` | `RECEIPT_SUBMITTED` | `createdAt` | `/dashboard/tenders/payments` |
| Receipts | `providerSubscriptions` | `RECEIPT_SUBMITTED` | `createdAt` | `/dashboard/providers/subscriptions` |
| Receipts | `marketFeatured` | featured-placement receipt `RECEIPT_SUBMITTED` | `updatedAt` | `/dashboard/market-settings` |
| Receipts | `platformCharges` | «فواتير مونترا» receipt `RECEIPT_SUBMITTED` (not `MARKET_INVOICE` / `JOB_PAYMENT`) | `updatedAt` | `/dashboard/platform-charges` |
| Receipts | `marketPayments` | managed-market chat invoice `AWAITING_CONFIRMATION` (bank/InstaPay receipt) | `updatedAt` | `/dashboard/market-payments` |
| Receipts | `jobPayments` | instant technician `JOB_PAYMENT` charge `RECEIPT_SUBMITTED` | `updatedAt` | `/dashboard/providers/instant?view=payments` |
| Disputes | `cabinDisputes` | cabin order with `disputeOpenedAt` set while the deposit is held (`CONFIRMED`) | `disputeOpenedAt` | `/dashboard/cabin-orders?attention=DISPUTED` |
| Disputes | `instantJobDisputes` | instant technician job `DISPUTED` (customer or technician objected; an admin decides) | `disputedAt` | `/dashboard/providers/instant?view=disputes` |
| Disputes | `contractVisitDisputes` | maintenance-contract visit `DISPUTED` by the customer | `updatedAt` | `/dashboard/providers/contracts?disputed=1` |
| Fulfilment | `cabinEscalated` | cabin order `assignmentState = ESCALATED` (every factory refused / timed out), not cancelled/delivered | `escalatedAt` | `/dashboard/cabin-orders?attention=ESCALATED` |
| Fulfilment | `subOrdersNeedSourcing` | sub-order `CONFIRMED` with no supplier on a confirmed/processing order (supplier selection found nobody, or a supplier could not source it) | `createdAt` | `/dashboard/fulfilment?kind=needsSourcing` (GET `/admin/fulfilment-queue?kind=needsSourcing`) |
| Fulfilment | `subOrdersDeliveryFailed` | sub-order `DELIVERY_FAILED` | `deliveryFailedAt` | `/dashboard/fulfilment?kind=deliveryFailed` |
| Verification | `customerVerifications` | technician/company verification `PENDING` | `createdAt` | `/dashboard/verifications` |
| Verification | `partnerApplications` | application `NEW` or `CONTACTED` | `createdAt` | `/dashboard/partner-applications` |
| Reports | `marketReports` | open-market report `OPEN` | `createdAt` | `/dashboard/market-reports` |
| Reports | `serviceReports` | services report `OPEN` | `createdAt` | `/dashboard/providers/reports` |
| Reports | `usedReports` | used-market report `OPEN` | `createdAt` | `/dashboard/used-market?tab=reports` |
| Content | `usedListings` | used listing `PENDING_REVIEW` (safety review) | `createdAt` | `/dashboard/used-market?tab=pending` |
| Content | `pendingReview` | supplier price held by the deviation guard | `updatedAt` | `/dashboard/listings/pending-review` |
| Content | `itemRequests` | catalog item request `PENDING` | `createdAt` | `/dashboard/item-requests` |
| Other | `returns` | return `REQUESTED` | `requestedAt` | `/dashboard/returns` |
| Other | `supportTickets` | ticket `OPEN` | `createdAt` | `/dashboard/support` |

## Decision notices (what the person who submitted hears back)

| Decision | Notice |
|---|---|
| Partner application approved | in-app notice on the new trader account (links to market settings: `/dashboard/market/settings` on the portal, `trader/market-settings` in the business app), email if given, SMS if configured |
| Partner application approved with an email (approve dialog or application) | the account also gets that email and a random 16-character temporary password, sent **by email only** (never in-app/SMS/push, never returned by the API; the response says `temporaryPasswordEmailed`). There is no forced-change flag on `User` yet: the email tells the owner to change it from Settings › Password at once (follow-up: a `mustChangePassword` flag in auth) |
| Supplier application with a verified phone, `partners.autoApproveSuppliers` on (default) | approved at once as an **unverified** trader (`reviewedById` null, note «تمت الموافقة تلقائيًا»); admins get «مورد جديد فُتح حسابه تلقائيًا» and verify the trader later. Cabin factories stay manual |
| Partner application rejected | email if given, SMS if configured (includes the reason) |
| Pro verification approved/rejected | in-app + push (existing) |
| Receipts: order/cabin deposit, commission payment, tender payment, provider subscription, service request | confirm/reject notices (existing) |

Notices fire only on a real state change: a second approve answers 409 and sends nothing, and saving
notes on an already-rejected application stays silent. Each channel is best-effort and never fails the
admin's decision. WhatsApp is not used for applicants: they have not written to us, and a cold message
needs an approved template.

## Added with the business gaps (docs/APPROVALS.md)

`walletTopups`, `marketSubscriptions` (receipts), `walletWithdrawals`, `walletAdjustments` (money, always manual), `referralReview`, `dealRewards`, `dealRewardDisputes`, `pilotWaitlist` (growth). The full page with deadline, owners and the daily digest is «طابور الموافقات» (`/dashboard/approvals`).

## Added with unmet demand (concierge item 4)

`supplierTasks` — open «دوّر على مورّد» tasks (status OPEN or IN_PROGRESS); label in `approvals.service.ts` and `needs-action.ts`; links to `/dashboard/supplier-tasks`.

## Stage 2 fixes

- Prisma 5 refuses `{ field: { not: null } }` on a required column. The oldest-age lookup used it on every source, so
  every queue aged by `createdAt` / `updatedAt` (tender and provider receipts, reports, returns, support, ...) failed
  and was silently left out of the box. It now adds the filter only for nullable age fields (`ageFieldIsNullable`).
- `serviceRequests` and `financialDispositions` left the inbox on 2026-12-24 with their pages (bookings and contracts of the time Montra did the work itself).
- A unit test fails if a source names an unknown model or age field.
