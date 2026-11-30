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

## Who is a provider

- A `User` whose pro verification an admin approved (`proType` TECHNICIAN | COMPANY + `proVerifiedAt`), who created a
  `ServiceProviderProfile` (`PUT /provider/profile`). Revoking the verification takes the profile out of the directory
  and out of matching at once (the row stays).
- `provider-eligibility.ts`: `providerEligibility(prisma, userId)`, `isVerifiedProvider`, and
  `isVerifiedCompanyProvider(prisma, userId)` (used by tenders: active, verified COMPANY with a non-hidden profile).
- Business app: `/auth/me` and the sign-in session now carry `proVerifiedAt` and `serviceProviderId`; a CUSTOMER with
  them opens the third mode «خدمات» (`/(provider)/jobs`). No TraderProfile needed. Web dashboard: `/provider`.

## Flow

| Step | Endpoint | Notes |
|---|---|---|
| Directory | `GET /providers?countryCode&regionId&categoryId&group&brand&kind&minRating&search&page&limit` (public); `GET /providers/sitemap` (ids for the storefront sitemap) | Listed: verified, active, not hidden. Ranked (`rankProviders`): subscribers first only in paid phases, then a Bayesian rating (one 5★ does not beat twenty 4.8★), response rate, review count. Bio is contact-masked; phones never public. |
| Profile | `GET /providers/:id` (public; signed in adds `me`: contact/rating state), `GET /providers/:id/reviews` | |
| Contact from profile | `POST /providers/:id/contact` | Recorded as a `ServiceContactReveal` (no job); 20 new profile contacts / day / customer. |
| Post a job | `POST /service-jobs` `{categoryId, title, description?, elevator?{type,floors,loadKg,ageYears,machineRoom}, brand?, images?, voiceNoteUrl?, countryCode, regionId?, city?, preferredTime?, preferredDate?, urgent?, source?}` | Own media only (`MEDIA_NOT_ALLOWED`). Cap `SERVICE_JOBS_PER_DAY` (5) / `_PRO` (15) → 429 `SERVICE_JOB_CAP`. Open `providers.jobTtlDays` (7). Returns the job + `providersNotified`. |
| Matching | `ServiceJobsDispatcher` | `matchesJob`: category offered, same country, region covered (or whole country; a job without region reaches the whole country), accepting jobs, not muted/hidden, still verified, never the customer's own profile. Dispatch rows (`notifyPending`), worker every 15 s → in-app notice + push. A provider that saves its profile gets the matching open jobs in its inbox (backfill, no notice per job). |
| Provider inbox | `GET /provider/jobs?tab=new|offered|closed|history`, `GET /provider/jobs/:id` (marks seen) | Customer anonymous: `requester {proType, companyName (COMPANY), jobsCount}`; title/description contact-masked. |
| Offer | `PUT /provider/jobs/:id/offer` `{visitFee?, estimateMin?, estimateMax?, availability?, availableFrom?, note?}` · `DELETE …/offer` · `POST …/decline` | Amounts in the job country's currency, rounded to its minor units. Edits free. New offers: 60/day (`SERVICE_OFFERS_PER_DAY`) and the monthly quota (below) → 403 `PROVIDER_QUOTA_EXCEEDED` {limit, resetsAt}. Muted/hidden → 403 `PROVIDER_MUTED`. |
| Customer sees offers | `GET /service-jobs/:id` | Offer note/availability masked until the reveal (`contactMasked`). Notice + push on the first offer, then batched (at most every 10 min). |
| Reveal | `POST /service-jobs/offers/:offerId/contact` | Phone, WhatsApp, wa.me link, offer text unmasked; recorded (one per customer+offer). |
| Rate | `POST /service-jobs/offers/:offerId/review`, `POST /providers/:id/review` (profile contact), `POST /providers/reveals/:revealId/review` | `ratingDecision` (market-policy): from 24 h after the reveal (`RATING_TOO_SOON`), never own profile / shared phone (`RATING_OWN_PROVIDER` / `RATING_SAME_PHONE`), new accounts (< 14 days, not verified pro) stored but not counted. One rating per reveal = per job. Rating = public, counted reviews, each customer once. Reminder notice 3 days after a reveal. |
| Close / cancel | `POST /service-jobs/:id/close`, `…/cancel` | Expired jobs: offers expire; "expired without offers" notice. |
| Report | `POST /service-reports` `{targetType OFFER|PROVIDER (customer) / JOB|CUSTOMER (provider), reason, note?, offerId?, providerId?, jobId?}` | Same pattern as market reports: 20/day, repeat of an open report returns it. |

## Monetization phases (admin settings, no code change)

`GET/PUT /admin/services/settings` → `{phase, freeJobsPerMonth, subscriptionPrices, bookingCommissionPercent, jobTtlDays}`

| Key | Default | Meaning |
|---|---|---|
| `providers.phase` | `OPEN` | `OPEN` free for all · `SUBSCRIPTION` · `BOOKING` |
| `providers.freeJobsPerMonth` | 5 | New offers per UTC calendar month without a subscription (SUBSCRIPTION/BOOKING). 0 = subscribers only. |
| `providers.subscriptionPrices` | `{}` | Monthly price per country in its currency, e.g. `{"EG":300,"SA":99}`; no price = not sold there. |
| `providers.bookingCommissionPercent` | 10 | Montra's share of a booked visit fee (phase 3). |
| `providers.jobTtlDays` | 7 | Days a job accepts offers. |

- Tier (`ServiceProviderProfile.tier`): `FREE`, `SUBSCRIBED` (while `subscribedUntil` is ahead; a lapsed one is FREE
  without any cron), `EXEMPT` (admin: partners, unlimited). Rules: `provider-policy.ts` (`offerGate`, `effectiveTier`,
  `subscriptionPeriod`) with specs.
- Subscription: `GET /provider/subscription` (price, methods, bank details, history), `POST /provider/subscription
  {months 1–12, method WALLET|BANK_TRANSFER}`. WALLET: instant, one idempotent DEBIT (`provider-subscription:<id>`,
  reason ADJUSTMENT) under a wallet row lock; only when the country currency is the wallet's (EGP). BANK_TRANSFER:
  `POST /upload/receipt` then `POST /provider/subscription/:id/receipt` (receipt claimed exclusively, like wallet
  top-ups); finance/admin approve or reject at `/admin/services/subscriptions`. Renewing early extends from the end.
- Phase 3 BOOKING: settings, the `ServiceBooking` model and the `bookingAvailable` flag on offers (visit fee > 0) exist;
  `POST /service-jobs/offers/:id/book` answers 409 `BOOKING_OFF` outside the phase and 501 `BOOKING_NOT_READY` in it.
  **TODO**: create the booking (`bookingCommission`), take the payment (wallet/receipt patterns above), hold it, reveal
  the contact, settle to the provider minus the commission after the visit, refunds.

## Notifications and push

In-app notifications mirrored to the apps by `NotificationPushService` (both apps get them: a provider is a customer
account). `data.screen`: `provider-job` (business «خدمات» → `/provider/job/[id]`), `provider-subscription`
(→ `/provider/subscription`), `service-job` (customer → `/technicians/jobs/[id]`), `rate-provider`
(→ `/technicians/jobs/[id]?rate=<offerId>`), `provider-profile` (→ `/technicians/[id]`). Types reused to avoid altering
the MySQL enum: `SERVICE_REQUEST_CREATED` (new job), `SERVICE_REQUEST_UPDATED` (offers, expiry, rating reminder),
`PAYMENT_RECEIVED` (subscription) with `metadata.kind`. Texts are rendered in the recipient's language.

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

Open: Meta approval of the `montra_service_job` template; the phase 3 payment flow.
