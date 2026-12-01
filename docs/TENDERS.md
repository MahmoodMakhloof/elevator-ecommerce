# المناقصات (Tenders)

A customer puts a job (any admin-managed service category — installation, maintenance, scaffolding, motor
rewinding… — plus parts SUPPLY or OTHER; several at once) to verified companies. Companies pay an entry fee to see the full file and place a **sealed** bid. After the deadline
(or an early close) the customer compares the bids and awards one company. Contacts are revealed between the
two and they deal directly: Montra is not a party.

Backend: `backend/src/tenders/` · Migration: `20261201170000_tenders` · Specs: `tender-policy.spec.ts`,
`tender-payments.service.spec.ts`, `tenders.service.spec.ts`.

## Lifecycle

`DRAFT → PENDING_PAYMENT → OPEN → CLOSED (bids revealed) → AWARDED`, or `CANCELLED` / `EXPIRED_NO_BIDS`
(`tender-policy.ts` `nextStatus`).

| Step | Endpoint | Rule |
|---|---|---|
| Create | `POST /tenders` | Contract below. Saved as `DRAFT`. Country must be enabled and have fees configured. Deadline within `minDurationHours`…`maxDurationDays`. 10 per customer per day. |
| Edit | `PATCH /tenders/:id` | `DRAFT`, or `PENDING_PAYMENT` with no receipt under review (`canEdit`). Country change only in `DRAFT`. Web `/tenders/new?edit=<id>`, app `tender/new?edit=<id>`. |
| Publish | `POST /tenders/:id/pay {method}` | `WALLET`: debited now (no overdraft, wallet currency must match) → `OPEN`. `BANK_TRANSFER`: a `PENDING` payment + bank details → `PENDING_PAYMENT`; `POST /tenders/payments/:pid/receipt {proofImageUrl}` (from `POST /upload/receipt`, claimed for that payment only); finance confirms → `OPEN`. Fee 0 → `OPEN` at once. The entry fee is frozen when the tender opens. |
| Join | `POST /bidder/tenders/:id/join {method}` | Same payment options. Before joining a bidder sees a **teaser** only: title, services, region, deadline, number of lines/files, entry fee, creation date, plus (COMPLETE-SERVICES) the owner's optional `scale` (`buildingType`, `floors`, `elevatorsCount`, `valueBand`), `companiesJoined`, and `customer` (seriousness: published, awarded, cancelled, `awardRate`, `reliability` from companies' ratings, member since). |
| Bid | `PUT /bidder/tenders/:id/bid` | `totalAmount`, optional per-service `breakdown`, per-line `lines` (when the tender has items), `executionDays`, `warranty`, `paymentTerms`, `notes`, `attachments`. Edit or `POST …/bid/withdraw` until the deadline. |
| Close early | `POST /tenders/:id/close` | Needs ≥ 1 bid. Companies that joined but had not bid get their entry fee back. |
| Deadline | scheduler | With bids → `CLOSED`. Without → `EXPIRED_NO_BIDS` and the creation fee is refunded. |
| Award | `POST /tenders/:id/award {bidId}` | `CLOSED` only. Everyone is notified. Owner gets `winnerContact`; the winner gets `customerContact` in `GET /bidder/tenders/:id`. A COMPANY winner gets a `ServiceContactReveal` (so the rating feeds its provider profile). |
| Rate | `POST /tenders/:id/review {rating, comment?}` | Market rules (`market-policy.ts ratingDecision`): 24 h after the award, never your own/same-phone company, new accounts stored but not counted, one per tender (`TenderReview`). Mirrored into `ServiceProviderReview` (company) or `Review` (trader) and the profile rating is recomputed (`aggregateRatings`). Reminder push 3 days after the award. |
| Cancel | `POST /tenders/:id/cancel` | Any non-final state except `AWARDED`. See refunds. |

## Who may bid

`isVerifiedCompanyProvider` (`providers/provider-eligibility.ts`): active, admin-verified `COMPANY` with a
non-hidden `ServiceProviderProfile`. When the tender wants `SUPPLY`, an approved parts trader may bid too
(`TraderProfile` active, not anonymized, not muted). Technicians never. Never on your own tender.
`GET /bidder/tenders/eligibility`, `GET /bidder/tenders?countryCode&service&regionId` (default country: the
provider profile's or the trader's), `GET /bidder/tenders/mine`.

## Sealed bids

Amounts leave the backend only through `tender-policy.ts`: `bidForBidder` (your own bid) and `bidsForOwner`
(counts only until `CLOSED`/`AWARDED`; then submitted bids, cheapest first). Admins get the same view (counts
before close; no override). Notifications and pushes never carry an amount. Other bidders never see anyone
else's amounts, before or after close. Contact details typed in a bid are masked (`contact-mask.ts`) for the owner
except the winner's after the award; the tender text is always masked for bidders.

## Fees and refunds

Settings (admin → الإعدادات → المناقصات, `settings-registry.ts`): `tenders.enabled`, `tenders.creationFee`,
`tenders.entryFee` (Egypt, EGP), `tenders.feesByCountry` (JSON `{"SA":{"creation":200,"entry":100}}` in each
country's own currency; EG there overrides the plain numbers), `tenders.minDurationHours` (24),
`tenders.maxDurationDays` (90). **One creation fee and one entry fee per country** (not per service): a tender
may want several services, so a per-type fee would be ambiguous. A country other than EG without a map entry
cannot host tenders (409 `TENDER_FEES_NOT_CONFIGURED`) — charging EGP amounts in another currency would be wrong.

| Event | Creation fee | Entry fees |
|---|---|---|
| Deadline, no bids | refunded | kept |
| Early close | kept | refunded to those who had not bid |
| Customer cancels, nobody joined | refunded | — |
| Customer cancels, someone joined | kept | all refunded |
| Admin cancels | rule above unless the admin decides (`refundCreationFee`) | all refunded |
| Receipt confirmed after the tender moved on (cancelled, deadline passed, hidden) | refunded at once (tender back to `DRAFT` if it was waiting) | refunded at once |

Money moves through `WalletService.applyEntryTx` inside the same transaction as the status change (row locks on
the tender and the payment). Idempotency: one debit per payment (`tender-fee:<paymentId>`), at most one refund
per payment (`tender-refund:<paymentId>`), and the payment row moves `CONFIRMED → REFUNDED` in the same
transaction, so a retry or double click never pays twice. Fee debits use reason `ADJUSTMENT` with reference
`tender:<id>` (no new `WalletEntryReason`, to avoid a MODIFY on a shared enum column). The wallet is EGP: a fee in
another currency is paid by transfer and its refund becomes `REFUND_DUE` for finance to pay by hand
(`POST /admin/tenders/payments/:id/mark-refunded {reference}`).

## Files

`POST /tender-files` (multipart `file`): PDF, xlsx/xls/csv, docx/doc, DWG/DXF, ZIP, images; 15 MB each,
300 MB per user per day; bytes are checked against the extension. Stored **privately** (`tenders/<file>`).
Returns `{ id, url: '/api/v1/tender-files/<file>', name, size, mime }` — pass it in `attachments`.
`POST /tender-files/:file/link` → a 5-minute signed `GET /tender-files/dl/:file?u&exp&sig` (streams locally,
presigned redirect on S3). Access: tender files → owner, paid entrants, admins; bid files → the bidder, and the
owner/admins only after close; unattached uploads → the uploader. Unattached files are swept after 7 days.
Server side: `TenderFilesService.storeBuffer(userId, buffer, name)` (used by the BOM tool for its Excel).

## Contract with the BOM tool (C)

```
POST /tenders  { title, description?, services: string[] (≥1: service category slugs from
                 GET /service-categories?countryCode, and/or SUPPLY, OTHER; legacy upper-case values are mapped), countryCode, regionId?, deadline (ISO),
                 siteVisitNote?, attachments?: { url, name?, size?, mime? }[], items?: [{ itemId?, name, specs?, quantity, unit? }],
                 sourceProjectId? }  → { id, status: 'DRAFT', … }
TendersService.createDraft(userId, dto)
```

Web `/tenders/new?fromProject=<id>|fromDraft=<token>`, app `/tender/new?fromProject=|fromDraft=` read the
pre-fill (docs/BOM_TOOL.md).

## Notifications

In-app `SYSTEM_ALERT` rows (no enum change) with `metadata { tenderId, tenderRole: owner|bidder, kind }` and
`metadata.i18n` (`tenders.*` in `backend/src/i18n`), pushed by the central mirror: `data.screen` = `tender`
(customer app `/tender/[id]`) or `tender-bid` (business app `/tenders/[id]`). New tenders are announced once to
up to 500 eligible bidders in the country (`announcedAt`).

## Scheduler

`TendersScheduler` every minute under `CronLockService.withLock('tenders-tick')`: deadlines, announcements,
rating reminders, orphan-file sweep. Each step is idempotent (row lock + status re-check, or a claimed timestamp).

## Admin

`/admin/tenders` (list, filters, `kpis`), `/admin/tenders/:id` (participants and whether they bid; amounts only
after close), `hide` / `unhide` / `cancel {reason, refundCreationFee?}`, `/admin/tenders/payments` (receipt queue:
`confirm`, `reject {reason}`, `mark-refunded`). Pages: `frontend-admin/app/dashboard/tenders/**`.

## Screens

- Web (frontend-client): `/tenders`, `/tenders/new`, `/tenders/[id]`; companies `/provider/tenders`, `/provider/tenders/[id]`.
- Customer app: `tender`, `tender/new`, `tender/[id]` (entry in the Projects tab).
- Business app: `tenders`, `tenders/[id]` (entry in «خدمات» More and trader More).
- Trader portal (frontend-trader): `/dashboard/tenders`, `/dashboard/tenders/[id]` (sidebar «المناقصات», TRADER
  role): teasers, join (wallet or transfer + receipt), private file, sealed bid with attachments, outcome and
  the customer's contact when won (`lib/tenders/api.ts`, `components/tenders/kit.tsx`).

Services wanted: see docs/SERVICES.md "Tenders and categories" (slugs + SUPPLY / OTHER, legacy mapping).

## Seriousness, follow-up and mutual ratings (COMPLETE-SERVICES)

Pure rules in `tender-policy.ts` (spec `tender-trust.spec.ts`); migration `20261202120000_services_contracts_trust`.

- **Scale** (optional, create/edit): `buildingType` (`TENDER_BUILDING_TYPES`), `floors` 1–200, `elevatorsCount` 1–500,
  `valueBand` (`UNDER_100K | 100K_500K | 500K_2M | 2M_10M | OVER_10M`, in the tender's currency) → 400 `TENDER_SCALE`.
- **Customer record** (`customerTenderRecord`): award rate = awarded ÷ (awarded + cancelled by the customer after
  publishing + closed with bids but not awarded for 30 days). Expired without bids is not counted. Shown on teasers
  (web `/provider/tenders`, trader portal, business app) and in the admin tender detail.
- **Follow-up** «المشروع ماشي؟»: `tenders.followUpDays` (30; 0 = off) after the award both sides are asked once
  (`followUpAt`). Owner `POST /tenders/:id/progress {status ON_TRACK|DELAYED|STOPPED}`, winner
  `POST /bidder/tenders/:id/progress`. Views carry `followUp`.
- **Company rates the customer**: winner `POST /bidder/tenders/:id/rate-customer {rating, comment?}` (24 h after the
  award, once: `tender_customer_reviews`) → customer `reliability`; the owner sees `companyReview`. The owner still rates
  the company with `POST /tenders/:id/review`.
- **Admin KPIs** (`GET /admin/tenders/kpis`): `scaleFilledRate`, `followUp {asked, owner, company}`,
  `customerRatings {count, average}`, `customers {withHistory, avgAwardRate}`.
