# الفنيون والشركات و«اطلب فني» (Services)

Verified technicians and installation/maintenance companies get a public profile in a directory. Customers contact
one directly, or post a job («اطلب فني») that reaches every matching provider; providers answer with offers; the
customer compares, reveals a contact and deals directly (Montra is not a party), then rates. Same integrity rules as
the open market (`docs/OPEN_MARKET.md`).

Backend: `backend/src/providers/` (module, profiles, directory, subscriptions, reports, admin) and
`backend/src/service-jobs/` (jobs, offers, dispatcher, scheduler) · Migration: `20261201160000_service_providers`
(additive: new tables only) · Settings: `system_settings` rows, category `providers`.

## Service categories (admin-managed)

`ServiceCategory` rows (seeded by the migration, edited at `/dashboard/providers/categories`): `slug`, `nameAr`,
`nameEn`, `translations`, `icon`, `group` (`ELEVATOR` | `SITE_WORKS` | `ENGINEERING` | `LOGISTICS`), `sortOrder`,
`isActive`, `countries` (ISO2 list; null/[] = every country). Seed: installation, maintenance, repair, modernization,
inspection, `motor-rewinding` «لف وإصلاح المواتير» (ELEVATOR); scaffolding, civil-works, steel-structures, electrical,
glass-cladding, painting-finishing (SITE_WORKS); cranes-transport (LOGISTICS); survey-design (ENGINEERING).

- Public: `GET /service-categories?countryCode` (active, offered there, ordered by group then sortOrder).
- Admin: `GET|POST /admin/services/categories`, `PATCH|DELETE /admin/services/categories/:id` (a category with jobs
  cannot be deleted: 409 `CATEGORY_IN_USE`, deactivate it).
- Other modules: `listActiveServiceCategories(prisma, countryCode?)` and `filterServiceCategorySlugs(prisma, slugs,
  countryCode?)` in `providers/service-categories.ts` (tenders «services wanted»).

## «أعمال سابقة» and «خدمات أخرى» (v11 roles, migration `20261208100000_provider_works`)

- **Service kinds** are the admin-managed categories above: installation, maintenance, repair, modernization, scaffolding
  (`scaffolding` «سقالات»), civil works (`civil-works` «أعمال مدنية»)… plus the new `other` «خدمات أخرى». Installation is
  open to technicians and companies alike (no rule restricts a category by provider kind). A provider picks the services
  it offers (`categoryIds`); with `other` it says which in `otherServices` (≤ 200, public, contact-masked). A job in
  `other` must say which in `otherService` (2–120 characters, else 400 `OTHER_SERVICE_REQUIRED`); dispatch is unchanged
  (providers offering the job's category, in its country/region).
- **Past work** (`ProviderWork` per user + service: `caption` ≤ 300; `ProviderWorkPhoto`: ≤ 8 per service, our
  uploads only — `POST /upload/image`, refused otherwise with 400 `MEDIA_NOT_ALLOWED`). Keyed by the user so an applicant
  can add proof before approval. Who: verified pros, users with a PENDING/APPROVED verification, or `declaredRole`
  TECHNICIAN/COMPANY (else 403 `NOT_A_PROVIDER`).
- **What the account is** (`User.declaredRole`): `POST /verification` sets it to the type applied for while the account is
  not verified yet (it was left as «customer»); an approval sets it to the approved type, unless the person said OWNER
  after applying. The homes, the account pages and the verification card follow it (`docs/UX_IA.md`, «الحالات الأربع»).
  - `GET /provider/works` → `{ max, maxCaption, offeredCategoryIds, items: [{ id, category, caption, updatedAt, photos: [{ id, url, hidden, hiddenReason }] }] }`
  - `PUT /provider/works/:categoryId` `{ caption?, photos: string[] }` replaces that service (kept photos keep their
    moderation; an empty caption + no photos deletes it) · `DELETE /provider/works/:categoryId`
  - Public: `GET /providers/:id` adds `works: [{ category, caption, photos: [{ id, url }] }]` — only offered services,
    hidden photos never; `GET /service-jobs/:id` adds `offers[].works` (the provider's group for the job's service, or null).
  - Admin: `GET /admin/services/works?userId=` (hidden included), `POST /admin/services/works/photos/:id/hide {reason?}`,
    `POST …/unhide` — shown on the verification detail and the provider page.
- Year-1 truth unchanged: Montra does not do the work, providers set their own prices, no service fees.

## Who is a provider

- A `User` whose pro verification an admin approved (`proType` TECHNICIAN | COMPANY + `proVerifiedAt`), who created a
  `ServiceProviderProfile` (`PUT /provider/profile`). Revoking the verification takes the profile out of the directory
  and out of matching at once (the row stays).
- Verified is not enough to receive jobs: they reach the **profile**. Until it is saved, Home, `/provider` and the tenders page
  show one card that opens the profile form, and the approval notice says the same (`verification.approved.setup.*`).
- `provider-eligibility.ts`: `providerEligibility(prisma, userId)`, `isVerifiedProvider`, and
  `isVerifiedCompanyProvider(prisma, userId)` (used by tenders: active, verified COMPANY with a non-hidden profile).
- Mobile: `/auth/me` and the sign-in session carry `proVerifiedAt` and `serviceProviderId`. Since phase 3 the provider side
  lives in the **customer app** as «حسابي كمقدّم خدمة» (Account tab → `/provider`; the business app no longer has a
  «خدمات» mode). Screens (`apps/customer/app/provider/`): `index` (home: inbox tabs new / offered = my offers / closed /
  history + shortcuts), `profile`, `edit`, `reviews`, `subscription`, `job/[id]`, `contracts`, `contract/[id|new]`,
  `tenders` + `tenders/[id]` (verified companies bid; i18n `bids`). Not verified (`myProvider().eligible === false`):
  the home shows the verification status and the apply flow (`/settings/verification`) instead of the inbox.
  A verified provider who opens the business app sees a short «your account moved» screen (`/unsupported`) with a
  `montra://provider` link. Web dashboard: `/provider` (unchanged).

## Flow

| Step | Endpoint | Notes |
|---|---|---|
| Directory | `GET /providers?countryCode&regionId&categoryId&group&brand&kind&minRating&search&page&limit` (public); `GET /providers/sitemap` (ids for the storefront sitemap) | Listed: verified, active, not hidden. Ranked (`rankProviders`): subscribers first only in paid phases, then a Bayesian rating (one 5★ does not beat twenty 4.8★), response rate, review count. Bio is contact-masked; phones never public. |
| Profile | `GET /providers/:id` (public; signed in adds `me`: contact/rating state), `GET /providers/:id/reviews` | |
| Contact from profile | `POST /providers/:id/contact` | Recorded as a `ServiceContactReveal` (no job); 20 new profile contacts / day / customer. |
| Post a job | `POST /service-jobs` `{categoryId, title, description?, elevator?{type,floors,loadKg,ageYears,machineRoom}, brand?, images?, voiceNoteUrl?, countryCode, regionId?, city?, preferredTime?, preferredDate?, urgent?, source?}` | Own media only (`MEDIA_NOT_ALLOWED`). Cap `SERVICE_JOBS_PER_DAY` (5) / `_PRO` (15) → 429 `SERVICE_JOB_CAP`. Open `providers.jobTtlDays` (7). Returns the job + `providersNotified`. |
| Matching | `ServiceJobsDispatcher` | `matchesJob`: category offered, same country, region covered (or whole country; a job without region reaches the whole country), accepting jobs, not muted/hidden, still verified, never the customer's own profile. Dispatch rows (`notifyPending`), worker every 15 s → in-app notice + push. A provider that saves its profile gets the matching open jobs in its inbox (backfill, no notice per job). |
| Provider inbox | `GET /provider/jobs?tab=new|offered|closed|history`, `GET /provider/jobs/:id` (marks seen) | Customer anonymous: `requester {proType, companyName (COMPANY), jobsCount}`; title/description contact-masked. |
| Offer | `PUT /provider/jobs/:id/offer` `{visitFee?, estimateMin?, estimateMax?, availability?, availableFrom?, note?}` · `DELETE …/offer` · `POST …/decline` | Amounts in the job country's currency, rounded to its minor units. Edits free; once the job closes, what was sent stays readable on the job page. New offers: 60/day (`SERVICE_OFFERS_PER_DAY`) and the monthly quota (below) → 403 `PROVIDER_QUOTA_EXCEEDED` {limit, resetsAt}. Muted/hidden → 403 `PROVIDER_MUTED`. |
| Customer sees offers | `GET /service-jobs/:id` | Offer note/availability masked until the reveal (`contactMasked`). Notice + push on the first offer, then batched (at most every 10 min). |
| Reveal | `POST /service-jobs/offers/:offerId/contact` | Phone, WhatsApp, wa.me link, offer text unmasked; recorded (one per customer+offer). |
| Rate | `POST /service-jobs/offers/:offerId/review`, `POST /providers/:id/review` (profile contact), `POST /providers/reveals/:revealId/review` | `ratingDecision` (market-policy): from 24 h after the reveal (`RATING_TOO_SOON`), never own profile / shared phone (`RATING_OWN_PROVIDER` / `RATING_SAME_PHONE`), new accounts (< 14 days, not verified pro) stored but not counted. One rating per reveal = per job. Rating = public, counted reviews, each customer once. Reminder notice 3 days after a reveal. |
| Close / cancel | `POST /service-jobs/:id/close`, `…/cancel` | «مع من اتفقت؟» starts from the answer already given on the job page (`deal`). Expired jobs: offers expire; "expired without offers" notice. |
| Report | `POST /service-reports` `{targetType OFFER|PROVIDER (customer) / JOB|CUSTOMER (provider), reason, note?, offerId?, providerId?, jobId?}` | Same pattern as market reports: 20/day, repeat of an open report returns it. |

## Monetization phases (admin settings, no code change)

`GET/PUT /admin/services/settings` → `{phase, freeJobsPerMonth, subscriptionPrices, jobTtlDays, contractBilling, contractCommissionPercent, instant{…}}`

| Key | Default | Meaning |
|---|---|---|
| `providers.phase` | `OPEN` | `OPEN` free for all · `SUBSCRIPTION`. A stored `BOOKING` (removed in the year-1 model: no bookings or fees through Montra) reads as `OPEN`. |
| `providers.freeJobsPerMonth` | 5 | New offers per UTC calendar month without a subscription (SUBSCRIPTION). 0 = subscribers only. |
| `providers.subscriptionPrices` | `{}` | Monthly price per country in its currency, e.g. `{"EG":300,"SA":99}`; no price = not sold there. |
| `providers.jobTtlDays` | 7 | Days a job accepts offers. |

- Tier (`ServiceProviderProfile.tier`): `FREE`, `SUBSCRIBED` (while `subscribedUntil` is ahead; a lapsed one is FREE
  without any cron), `EXEMPT` (admin: partners, unlimited). Rules: `provider-policy.ts` (`offerGate`, `effectiveTier`,
  `subscriptionPeriod`) with specs.
- Subscription: `GET /provider/subscription` (price, methods, bank details, history), `POST /provider/subscription
  {months 1–12, method WALLET|BANK_TRANSFER}`. WALLET: instant, one idempotent DEBIT (`provider-subscription:<id>`,
  reason ADJUSTMENT) under a wallet row lock; only when the country currency is the wallet's (EGP). BANK_TRANSFER:
  `POST /upload/receipt` then `POST /provider/subscription/:id/receipt` (receipt claimed exclusively, like wallet
  top-ups); finance/admin approve or reject at `/admin/services/subscriptions`. Renewing early extends from the end.
- Booking through Montra was removed (year-1 model): `POST /service-jobs/offers/:id/book` always answers 409 and
  `bookingAvailable` is always false. Payment for a visit happens between the customer and the technician.

## «فني فوري» (INSTANT dispatch, technicians PR1)

An Uber-like way to get a technician, **off by default**: `services.dispatchMode` = `OFFERS` (the flow above, unchanged)
or `INSTANT`. Switch it at `/dashboard/providers/settings` («الطلبات الفورية»). The mode is stamped on each job when
it is created, so flipping the switch never changes a job in flight. Maintenance-contract categories always use OFFERS.
Plan: `docs/plans/TECHNICIANS_INSTANT_PLAN.md`. Migration `20261215100000_instant_technicians` (additive).

- **Job**: `ServiceJob.mode` (`OFFERS`|`INSTANT`), `latitude`/`longitude`/`addressLine` (optional, from the request
  form); technicians may set a base point (`baseLatitude`/`baseLongitude`) on their profile. One `ServiceJobAssignment`
  per INSTANT job carries the state machine (`service-jobs/instant/instant-job.state.ts`, an allow-list: illegal moves
  answer 409 `INSTANT_ILLEGAL_STATE`): `DISPATCHING → ACCEPTED → EN_ROUTE → ARRIVED → REPORTED → PAID`, side exits
  `CANCELLED`, `EXPIRED`, `FELL_BACK` (continues as a normal OFFERS job), `DISPUTED`/`SETTLED` reserved for PR2/PR3.
- **Dispatch** (`instant-policy.ts` + `instant-jobs.service.ts`): candidates are ranked nearest first (known distance
  first, then weighted rating, response rate, fewest active jobs); a *wave* of `services.instant.waveSize` technicians
  gets the job for `acceptWindowSeconds`; the first to accept wins in one transaction (`POST /provider/instant/:id/accept`;
  the others get 409 `JOB_TAKEN`/`OFFER_EXPIRED`; a technician at `maxActivePerProvider` gets 409 `PROVIDER_BUSY`). When a
  wave lapses or everyone declines the next wave goes out (`maxWaves`); when waves run out the job falls back to OFFERS
  (`fallbackToOffers`) or expires. A scheduler tick (every 15 s, cron-locked) runs the waves, auto-confirms payment and
  nudges after a no-show.
- **Customer**: `GET /service-jobs/:id/instant` (poll 5 s) + `POST …/instant/{cancel,confirm-arrival,confirm-payment,reassign,review}`.
  He sees the technician card (trust badges, phone after acceptance when `shareContactsAfterAccept`), ETA, the report and
  confirms the payment (`CASH` or `TRANSFER_TO_TECH`, amount prefilled with the report total; a different amount flags the
  payment `mismatch` for admin). Never a commission or internal field.
- **Technician**: `GET /provider/instant/{pending,active,:jobId}`, `POST …/:jobId/{accept,decline,en-route,arrived,cancel}`,
  `PUT …/:jobId/report` (findings, parts, labour, visit fee, photos; totals computed server-side in Decimal). The customer
  stays masked until acceptance. Push `data.screen = provider-instant` (→ web `/provider/instant/:id`, app `/provider/instant/[id]`).
- **Admin**: board `/dashboard/providers/instant` (10 s refresh, per-state counts) and `/dashboard/providers/instant/:id`
  (timeline, waves, report, payment; cancel / re-dispatch / confirm arrival), endpoints `/admin/services/instant/jobs*`.
- **Channel switch** (`monetization/channel-presets.ts`): `GET /admin/monetization/channels`, `POST …/channels/technicians/{close,open}`
  (dry-run + preconditions, e.g. `NO_INSTANT_SUPPLY`) flip `services.dispatchMode` with the same guards as profit switches.
- **PR2 (commission, settlement, disputes)**: migration `20261217100000_instant_technicians_settlement` (additive:
  `service_job_settlements`, `ServiceJobAssignment.disputeFrom`). `PAID → SETTLED` after `services.disputeWindowHours`
  (sweep, exactly-once), commission invoice `JOB_COMMISSION` to the technician (money rules: `docs/MONEY.md`). Disputes:
  customer `POST /service-jobs/:id/instant/dispute`, technician `POST /provider/instant/:jobId/dispute` (`{reason}`; from `REPORTED`
  or `PAID` inside the window), admin/FINANCE `POST /admin/services/instant/jobs/:id/resolve-dispute`
  (`{resolution: CONFIRM|ADJUST|CANCEL, amount?, note}`); the customer view only gets `can.dispute`, `disputeUntil`,
  `dispute`, `resolution`. Technician: `GET /provider/earnings` + `money` on the job + dues banner (web `/provider/earnings`,
  app `/provider/earnings`). Admin: «التسويات» and «النزاعات» tabs on `/dashboard/providers/instant`, resolve buttons on the
  job page, commission / dues limit on `/dashboard/providers/settings`, ops-inbox source `instantJobDisputes`.
- **PR3 (payment through Montra)**: migration `20261218100000_instant_technicians_payment` (additive: enum value
  `SERVICE_JOB_PAYOUT`, `service_job_payments.refundAmount/refundWalletTxId/refundedAt`). Switch `services.jobPayment`
  (`DIRECT_CASH` default | `THROUGH_MONTRA`, EGP jobs, snapshotted per job). Customer `POST /service-jobs/:id/instant/pay`
  (wallet or bank receipt), admin/FINANCE `GET /admin/services/instant/payments` + `POST …/payments/:chargeId/{confirm,reject}`,
  `resolve-dispute` gains `REFUND`. Money rules in `docs/MONEY.md`. Customer view adds `paymentMode`, `pay`, `can.pay`; technician
  views add `paymentMode`, `montraPayment`, `money.heldByMontra/paidToWallet`. Web/app: pay step on the job stepper (reuses the
  receipt upload), technician job + earnings lines; admin: «المدفوعات» tab (receipt queue), payment mode badge on the board,
  REFUND on disputes, payment section on the job page, `jobPayment` selector in settings.
- **Realtime**: `JOB_EVENTS_PUBLISHER` is bound to the market-chat gateway (`SocketJobEventsPublisher`): `job.updated {jobId, version}`
  to `user:<id>` rooms. Clients keep polling every 5 s (fallback); socket subscription on the clients is not wired yet.
- **Not yet** (PR3): through-Montra payment (wallet/bank, escrow). Realtime is polling for now (`JobEventsPublisher` is a no-op hook for the chat work).

## Notifications and push

In-app notifications mirrored to the apps by `NotificationPushService` (both apps get them: a provider is a customer
account). `data.screen`: `provider-instant` (→ `/provider/instant/[id]`), `provider-job` (customer app → `/provider/job/[id]`), `provider-subscription`
(→ `/provider/subscription`), `provider-contract` (→ `/provider/contract/[id]`), `tender-bid` (→ `/provider/tenders/[id]`);
in the business app all of these open the «moved to the customer app» screen, `service-job` (customer → `/technicians/jobs/[id]`), `rate-provider`
(→ `/technicians/jobs/[id]?rate=<offerId>`), `provider-profile` (→ `/technicians/[id]`). Types reused to avoid altering
the MySQL enum: `SERVICE_REQUEST_CREATED` (new job), `SERVICE_REQUEST_UPDATED` (offers, expiry, rating reminder),
`PAYMENT_RECEIVED` (subscription) with `metadata.kind`. Texts are rendered in the recipient's language
(`src/i18n`): a count is written with its noun, `{count#offer}` → «عرضان», «3 عروض», «12 عرضًا» (`messages/nouns.ts`), money with the
Arabic currency name, and a push that starts with a Latin code keeps the Arabic direction (`inReadingOrder`).

**WhatsApp fallback** (`ServiceJobsScheduler.providerWhatsAppFallback`, every 5 min): a provider that did not open a
pushed job 20 min after the push gets the utility template named by `SERVICE_JOB_WA_TEMPLATE` (suggested
`montra_service_job`: "طلب فني جديد على مونترا: {{1}} — {{2}}" = service, place; URL button suffix = job id →
`https://montralift.com/provider/jobs/{{1}}`). Same machinery as the open market: `WHATSAPP_ENABLED`, quiet hours
08–22 in the provider's country (night-time countries are left out of the query), one attempt per dispatch
(`ServiceJobDispatch.whatsappAt`), backfilled rows never. Empty env = off until the template is approved. No
WhatsApp for the customer side yet (in-app + push only).

## Admin (`/admin/services/*`, ADMIN; subscriptions also FINANCE)

| Action | Endpoint |
|---|---|
| Providers | `GET providers?search&countryCode&status=active|muted|hidden|unverified&tier`, `GET providers/:id` (offers, reviews, subscriptions, reports) |
| Mute / hide | `POST providers/:id/mute {reason, until?}` · `unmute` · `hide {reason}` · `unhide` (mute = no jobs, no offers, still listed; hide = out of the directory, matching and contact) |
| Tier | `PATCH providers/:id/tier {tier, subscribedUntil?}` |
| Categories | `GET|POST categories`, `PATCH|DELETE categories/:id` |
| Jobs / offers | `GET jobs?status&countryCode&categoryId&noOffers&hidden&search`, `GET jobs/:id` (dispatches: notified / seen / declined), `POST jobs/:id/hide|unhide|close`, `POST offers/:id/hide|unhide` |
| Reviews | `GET reviews?hidden&providerId`, `PATCH reviews/:id/visibility {isPublic}` (rating recomputed) |
| Reports | `GET reports?status&countryCode&targetType`, `POST reports/:id/resolve {action DISMISS|NONE|HIDE_CONTENT|MUTE_PROVIDER|HIDE_PROVIDER|HIDE_REVIEW, note?, muteUntil?, reviewId?}` |
| Settings / KPIs | `GET/PUT settings`, `GET kpis?from&to&countryCode` (jobs per day/category, % with an offer, median minutes to first offer, reveal %, providers listed/muted/hidden/subscribers, response rate, ratings, pending receipts, subscription revenue, open reports) |
| Receipts | `GET subscriptions?status`, `POST subscriptions/:id/approve`, `POST subscriptions/:id/reject {reason}` |

## Screens

| App | Path | What |
|---|---|---|
| Storefront | `/technicians`, `/technicians/[id]` | Directory (filters), profile (contact, rating, report); in the sitemap, profile metadata server-rendered; header + drawer links |
| Storefront | `/technicians/request`, `/technicians/jobs`, `/technicians/jobs/[id]` | «اطلب فني», my jobs, offers / contact / rating |
| Storefront | `/provider`, `/provider/jobs/[id]`, `/provider/profile`, `/provider/reviews`, `/provider/subscription` (+ `/provider/tenders` by TENDERS, `/used`) | Provider dashboard (inbox, quota, stats), offer form, profile form, reviews, subscription; one nav (`app/provider/layout.tsx`); drawer link for verified pros |
| Admin | `/dashboard/providers` (+ `/categories`, `/jobs`, `/jobs/[id]`, `/[id]`, `/reviews`, `/subscriptions`, `/reports`, `/settings`) | Moderation, categories, reviews, receipts, reports, phase settings, KPIs |
| Customer app | `technicians`, `technicians/[id]`, `technicians/request`, `technicians/jobs`, `technicians/jobs/[id]` | Same as the storefront; entries: Home row, Projects hub card, Account «طلبات الفنيين» |
| Business app | `(provider)/jobs | profile | more`, `provider/job/[id]`, `provider/edit`, `provider/subscription`, `provider/reviews` (+ `tenders`, `used` from More) | «خدمات» mode |

## Tenders and categories

Done (PARITY-SWEEP): tender «services wanted» are the category slugs. `Tender.services` stores slugs
(`installation`, `scaffolding`, `motor-rewinding`, …) plus the tender-only `SUPPLY` (parts supply: traders may
bid) and `OTHER`. `tenders/tender-policy.ts`: `normalizeService(s)` / `normalizeServices` (legacy
INSTALLATION/MAINTENANCE/REPAIR/MODERNIZATION → slugs on read, used by every serializer and the bid breakdown),
`splitServices`, `storedServiceVariants` (browse filter matches legacy rows too). `TendersService.validateServices`
checks slugs with `filterServiceCategorySlugs(prisma, slugs, countryCode)` on create and edit (again when the
country changes) → 400 `TENDER_SERVICES`. Bid `breakdown[].service` keys are the canonical values. Web/apps pick
from `GET /service-categories?countryCode` grouped (ELEVATOR, SITE_WORKS, ENGINEERING, LOGISTICS) then SUPPLY /
OTHER: storefront `lib/tenders/services.tsx`, apps `features/tenders/kit.tsx` (`ServicePicker`,
`useServiceLabel`), trader portal `components/tenders/kit.tsx`, admin `lib/tender-services.ts`.

## Public entry for other modules (WhatsApp bot)

`ServiceJobsService.createJob(userId, dto: CreateServiceJobDto, now?)` is the **stable public method** to post a
«اطلب فني» job on behalf of a user (same validation, caps, matching and notifications as `POST /service-jobs`).
`ProvidersModule` exports `ServiceJobsService`; import the module and inject the service. Returns the job view +
`providersNotified`; throws the same HTTP errors (`SERVICE_JOB_CAP`, `MEDIA_NOT_ALLOWED`, …).

## Maintenance contracts (عقود الصيانة) — COMPLETE-SERVICES

Recurring maintenance between a provider and a customer. Montra records the agreement and the visits; **money is
off-platform** (only the agreed monthly price is stored). Rules: `service-jobs/contract-policy.ts` (specs);
service `service-contracts.service.ts`; scheduler `service-contracts.scheduler.ts`; migration
`20261202120000_services_contracts_trust` (`service_contracts`, `service_contract_visits`).

| Step | Endpoint | Rule |
|---|---|---|
| Who can I offer to | `GET /provider/contracts/candidates` | Customers who revealed my contact on a job or my profile (180 days), anonymous for profile contacts. |
| Propose | `POST /provider/contracts {jobId \| revealId \| customerPhone, elevatorsCount 1–200, buildingAddress, brand?, countryCode?, regionId?, city?, monthlyPrice, visitsPerMonth 1–8, months 1–36, startDate (−31…+180 days), terms?}` | Verified provider (`requireProvider forOffer`), 20 proposals/day. `customerPhone` must be a Montra account (404 `CONTRACT_CUSTOMER_NOT_FOUND`). Currency = the country's. → `PROPOSED` (expires after 14 days). |
| Customer answers | `POST /service-contracts/:id/accept` · `…/decline {reason?}` | The site and the app show the terms once more and ask before sending it. Accept → `ACTIVE`, visit schedule generated (`buildVisitSchedule`: N visits per contract month, spread evenly), both contacts shown. |
| Provider withdraws | `POST /provider/contracts/:id/withdraw` | `PROPOSED` only. |
| Log a visit | `PUT /provider/contracts/:id/visits/:visitId {visitedAt, notes?, photos? (our uploads), issues?: [{title, description?, needsPart?}]}` | `ACTIVE`; from 15 days before the due date; re-log allowed while not confirmed. `visitedAt` is a day, not a moment: today is accepted from midnight in the provider's country, whatever the hour the client sends (`canLogVisit`). |
| Customer confirms | `POST /service-contracts/:id/visits/:visitId/confirm` · `…/dispute {note}` | A logged visit stands under «يحتاج ردك» on Home and in «طلباتي» (`summary.logged`). Unanswered for 7 days → `CONFIRMED` (`confirmedBy AUTO`). Scheduled visits 10 days overdue → `MISSED`. |
| Issue needs a part | `partRequestDraft` on the customer's view of each issue | The apps put it into the open-market request form's **saved draft** (web `sessionStorage montra.market.draft`, app `MarketKeys.draft`; skipped when another request is in progress) and open the form pre-filled (`/market?title=&brand=`, app `/request/new?title=&brand=`). The customer adds photos and sends it. Optional link back: `POST /service-contracts/:id/visits/:visitId/issues/:index/part-request {partRequestId}`. |
| Cancel | `POST /service-contracts/:id/cancel {reason}` · `POST /provider/contracts/:id/cancel {reason}` · admin `POST /admin/services/contracts/:id/cancel` | `ACTIVE` only, reason ≥ 3 chars; future scheduled visits → `CANCELLED`, logged ones stay confirmable. |
| Renew | `POST /provider/contracts/:id/renew {monthlyPrice?, visitsPerMonth?, months?, terms?}` | From 60 days before the end to 30 days after it, one pending renewal; a new `PROPOSED` contract (`renewalOfId`) starting at the end. |
| Lists | `GET /service-contracts?status&page` («عقودي»), `GET /provider/contracts?status&page` («عقود الصيانة»), `GET …/:id` | |

Scheduler (every 10 min, cron lock): proposal expiry, completion at `endDate`, renewal notice 30 days before the end
(both sides, once), "visit tomorrow" reminder (both sides, once per visit), auto-confirm / missed, deal questions.
Notifications: `SERVICE_REQUEST_UPDATED` with `metadata { kind: SERVICE_CONTRACT_*, serviceContractId, contractRole }`
→ push `data.screen` `service-contract` (customer app `/technicians/contracts/[id]`) or `provider-contract`
(business app `/provider/contract/[id]`). i18n `contracts.*`.

**Profit switch** `providers.contractBilling` (default OFF) + `providers.contractCommissionPercent` (5): ON tags new
contracts `billing = IN_APP` and freezes the percent on each (`service_contracts.commissionPercent`). **Model: Montra
never holds the contract money.** Customer and provider settle the monthly price directly; Montra bills the
**provider** the commission, one `platform_charges` invoice (`CONTRACT_COMMISSION`) per started contract month
(daily job, due 14 days after the month starts, paid by wallet or receipt: docs/MONEY.md §3). No hold, payout or refund
is needed, and a cancelled contract is billed only for months that began before the cancellation. The switch cannot be
turned on with a 0 percent (docs/MONEY.md §4). Provider screens: storefront `/account/charges`.

## Deal confirmation («اتفقت مع مين؟ بكام؟»)

`service-jobs/deal-policy.ts` (specs), `service-deals.service.ts`, table `service_deals`. A row is created on the
customer's first reveal on a job (one per job) or on each profile contact (one per reveal); asked ~24 h later
(in-app + push, `metadata.kind SERVICE_DEAL`), `NOT_YET` re-asked after 3 days, at most 3 asks.
Answers: `HIRED {providerId? (one of the revealed providers; optional when only one), price?}`, `HIRED_ELSEWHERE {price?}`,
`NOT_YET`, `NO_DEAL` (= "gave up"). Endpoints: `GET /service-jobs/:id` carries `deal {pending, answer, options[], …}`;
`POST /service-jobs/:id/deal`; `POST /providers/reveals/:revealId/deal` (profile contacts; `GET /providers/:id` → `me.deal`);
`GET /service-jobs/deals/pending`. Feeds the trust badges and the admin KPIs (answer rate, hired-here rate, median price).

## Trust badges

`providers/trust-badges.ts` (specs). Columns on `service_provider_profiles` (`confirmedDeals`, `dealRatingShare`,
`activeContracts`, `badgesUpdatedAt`) refreshed nightly (02:40) and on change (deal answered, contract
accepted/cancelled/completed) by `ProvidersService.refreshBadges`. Every public provider view carries
`trust {memberSince, confirmedDeals (HIRED answers + tender wins), responseMinutes, response (UNDER_HOUR|SAME_DAY|WITHIN_DAYS, ≥ 5 jobs),
dealRatingShare (% of counted ratings from a confirmed deal), activeContracts, badges[]}`; reviews carry `confirmedDeal`
(«صفقة مؤكدة»). Shown on directory cards and profiles (web, customer app) and on the provider's own profile (business app).

## Admin KPIs (services)

`GET /admin/services/kpis` adds `contracts` (by status, proposed/accepted/accept rate, active contracts/elevators/monthly
value per currency, visit done rate, missed, disputed), `deals` and `trust`. Contracts: `GET /admin/services/contracts`,
`GET /admin/services/contracts/:id` (pages `/dashboard/providers/contracts[/id]`). Settings page explains each phase and switch.

## Screens (contracts, deals, badges)

| Surface | Customer «عقودي» | Provider «عقود الصيانة» |
|---|---|---|
| Storefront | `/technicians/contracts[/id]` (header menu, drawer, my jobs); deal box on `/technicians/jobs/[id]` and `/technicians/[id]` | `/provider/contracts` (propose form, `?jobId=`), `/provider/contracts/[id]`; link from the job page |
| Customer app | `technicians/contracts[/id]` (Account row, my jobs); deal box on job + profile | — |
| Business app | — | `provider/contracts`, `provider/contract/new?jobId=`, `provider/contract/[id]` (More, job page) |
| Admin | `/dashboard/providers/contracts[/id]`, KPIs on `/dashboard/providers/settings` | |

Open: Meta approval of the `montra_service_job` template; the phase 3 payment flow; in-app contract billing.
