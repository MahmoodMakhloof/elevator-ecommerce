# Technicians "INSTANT" (Uber-like) flow — implementation plan

Status: plan, 2026-12-13. Owner rules: every channel starts simple and direct with no profit; the managed/paid parts are separate switches flipped later one at a time, and the whole channel must also be closable with one button from the admin «channels control panel» (see §9).

Facts checked in code (master 41c4f8a9):
- Technicians use the **customer app** (`mobile/apps/customer/app/provider/*`) and web `frontend-client/app/provider/*`; the business app has no provider screens.
- Provider guard pattern: `@Roles('CUSTOMER','TRADER','CABIN_MANUFACTURER')` + `ProvidersService.requireProvider(userId, {forOffer})` (`backend/src/providers/providers.service.ts`), errors `NOT_VERIFIED_PRO` / `NO_PROVIDER_PROFILE` / `PROVIDER_MUTED`.
- Wallet: `WalletService.applyEntry/applyEntryTx` locks the row, unique idempotency key; EGP only; `WalletEntryReason` is a MySQL enum (MODIFY migration to add values).
- `PlatformChargesService.issue(input, tx)` is exactly-once by `idempotencyKey` and accepts a transaction client.
- Profit switches: `backend/src/monetization/profit-switch-rules.ts` (`K`, `PROFIT_SWITCH_KEYS`, `SWITCH_DEPENDENCY_KEYS`, `prerequisiteProblems`, `SWITCH_PLAN`); guard `guardProfitSwitchWrites` is called from `writeProviderSettings` (`providers/providers.common.ts`).
- Dispatch today: `ServiceJobsDispatcher` (`matchProviders`, `enqueue`, 15 s `notifyPending` under a cron lock); push route maps `providerJobId` → `provider-job` (`notifications/notification-push-route.ts`).
- Reusable: `ServiceContactReveal` allows `offerId=null` + `jobId` (rating via `ProvidersService.rateReveal`); `ServiceDeal` HIRED+price feeds trust badges/KPIs; `ServiceContractVisit` confirmedBy CUSTOMER|AUTO pattern.
- No socket gateway on master yet (managed-market PR adds one).

## 1. Switches (independent; each job snapshots them at creation)

Switch 1 — dispatch (not a profit switch):

| key | type | default | label |
|---|---|---|---|
| `services.dispatchMode` | select OFFERS\|INSTANT | OFFERS | طريقة توزيع طلبات الفنيين (عروض / فوري مثل أوبر) |
| `services.instant.acceptWindowSeconds` | number 30–900 | 120 | مهلة قبول الطلب الفوري للفني (ثانية) |
| `services.instant.waveSize` | number 1–50 | 3 | عدد الفنيين في كل موجة إرسال |
| `services.instant.maxWaves` | number 1–20 | 5 | أقصى عدد موجات قبل التحويل للعروض |
| `services.instant.fallbackToOffers` | boolean | 1 | تحويل الطلب لنظام العروض إذا لم يقبله أحد |
| `services.instant.radiusKm` | number 0–500 | 0 (region only) | نطاق البحث بالكيلومتر (0 = المنطقة فقط) |
| `services.instant.maxActivePerProvider` | number 1–10 | 1 | أقصى طلبات فورية نشطة للفني في وقت واحد |
| `services.instant.shareContactsAfterAccept` | boolean | 1 | إظهار رقمي العميل والفني لبعضهما بعد القبول |
| `services.instant.visitFeePolicy` | select CUSTOMER\|WAIVED_IF_REPAIRED | CUSTOMER | من يدفع رسوم المعاينة |
| `services.instant.autoConfirmPaymentHours` | number 1–720 | 72 | تأكيد المبلغ تلقائيًا إذا لم يرد العميل (ساعات، الدفع المباشر فقط) |
| `services.instant.noShowMinutes` | number 15–1440 | 120 | مهلة وصول الفني قبل السماح للعميل بطلب فني آخر (دقيقة) |

Switch 2 — commission (profit switch, mirrors contractBilling):

| key | type | default | label |
|---|---|---|---|
| `services.jobCommissionEnabled` | boolean, profitSwitch | 0 | تحصيل عمولة مونترا على الطلبات الفورية |
| `services.jobCommissionPercent` | number 0–100 | 0 | نسبة عمولة مونترا على الطلب الفوري (%) |
| `services.jobCommissionBase` | select LABOUR_AND_VISIT\|TOTAL | LABOUR_AND_VISIT | أساس حساب العمولة |
| `services.disputeWindowHours` | number 0–720 | 48 | مهلة الاعتراض قبل التسوية (ساعات) |
| `services.providerDuesLimit` | json per country | {} | الحد الأقصى لمستحقات مونترا غير المسددة على الفني |

Switch 3 — payment through Montra (profitSwitch, `profitOffValue: 'DIRECT_CASH'`):

| `services.jobPayment` | select DIRECT_CASH\|THROUGH_MONTRA | DIRECT_CASH | طريقة دفع الطلب الفوري (مباشر للفني / عبر مونترا) |

Wiring: registry (`settings-registry.ts`, domain services, ar+en), `PROVIDER_SETTING_KEYS`/`ProviderSettings`/`parseProviderSettings` (`providers/provider-policy.ts`), `writeProviderSettings`; `profit-switch-rules.ts`: commission-enabled + jobPayment in `PROFIT_SWITCH_KEYS`, percent in `SWITCH_DEPENDENCY_KEYS`, `isSwitchOn` case for jobPayment (=THROUGH_MONTRA), `prerequisiteProblems` refuses commission on with percent ≤ 0, two `SWITCH_PLAN` entries (commission step 2, THROUGH_MONTRA step 3).

Recommended flip order: (1) INSTANT (free convenience, cash, 0 %); (2) commission > 0 after 2027-06-13; (3) THROUGH_MONTRA last and optional. Each is safe alone (commission/payment only apply to INSTANT jobs).

## 2. Data model (additive migration per PR)

- `ServiceJob`: `mode VarChar(10) default 'OFFERS'` stamped at creation; optional `latitude`, `longitude`, `addressLine VarChar(300)` (shown only to the accepted provider).
- `ServiceJobDispatch`: `wave Int?`, `offerExpiresAt`, `acceptedAt`, `distanceKm Float?`, index `[providerId, offerExpiresAt]`.
- `ServiceProviderProfile`: `baseLatitude`, `baseLongitude` (optional).
- New `ServiceJobAssignment` (1:1 INSTANT job): `jobId @unique`, `providerId?`, `state VarChar(16) default DISPATCHING`; snapshots `paymentMode`, `commissionPercent Decimal(5,2)`, `currency`, `currencyDecimals`; `wave`, `nextWaveAt`, `etaMinutes`; timestamps accepted/enRoute/arrivalClaimed/arrived/reported/paid/settleAfter/settled/fellBack; `arrivedBy`/`paidConfirmedBy` (CUSTOMER|AUTO|ADMIN); cancel fields (by CUSTOMER|PROVIDER|ADMIN|SYSTEM, reason); dispute fields (+ `disputeResolution Json?`); `version Int`; indexes `[state,nextWaveAt]`, `[providerId,state]`, `[state,settleAfter]`.
- New `ServiceJobReport`: `jobId @unique`, providerId, revision, findings, workDone?, recommendations?, photos Json (own uploads only), parts Json `[{name,qty,unitPrice}]`, `partsTotal/labour/visitFee/total Decimal(15,3)`, currency, timestamps.
- New `ServiceJobPayment`: `jobId @unique`, mode, method (CASH|TRANSFER_TO_TECH|WALLET|BANK_TRANSFER), `amountReported`, `amountConfirmed`, currency, confirmedBy/At, `mismatch`, `platformChargeId?`.
- New `ServiceJobSettlement` (PR2): `jobId @unique`, providerId, mode, gross, commissionBase, commissionPercent, commissionAmount, netToProvider (Decimal), `platformChargeId? @unique`, `walletTxId? @unique`, `idempotencyKey @unique` (`JOB_SETTLE:<jobId>`), settledAt.
- `WalletEntryReason` + `SERVICE_JOB_PAYOUT` (PR3); `CHARGE_KINDS` + `JOB_COMMISSION` (PR2, prefix JC) and `JOB_PAYMENT` (PR3, prefix JP), subjectType 'ServiceJob'.

State machine (`backend/src/service-jobs/instant/instant-job.state.ts`, styled like `service-requests/service-request.state.ts`):
DISPATCHING → ACCEPTED | CANCELLED | FELL_BACK (waves exhausted, fallback on) | EXPIRED (fallback off).
ACCEPTED → EN_ROUTE | ARRIVED | CANCELLED (provider cancel before arrival → back to DISPATCHING excluding him, next wave immediately).
EN_ROUTE → ARRIVED (customer confirms; technician «وصلت» only sets arrivalClaimedAt + notifies) | CANCELLED.
ARRIVED → REPORTED (no cancel after arrival; "no work" = report with visit fee only).
REPORTED → REPORTED (revision) | PAID (cash: customer confirms amount or AUTO after autoConfirmPaymentHours; Montra: JOB_PAYMENT charge CONFIRMED) | DISPUTED.
PAID → SETTLED (scheduler at settleAfter = paidAt + disputeWindow) | DISPUTED (within window).
DISPUTED → PAID / SETTLED / CANCELLED by admin only. Customer sees "completed" at PAID; SETTLED is provider/admin only.

First-accept-wins (one `$transaction`): lock provider row `FOR UPDATE` → count active assignments (≥ max → 409 PROVIDER_BUSY) → dispatch row valid & `offerExpiresAt > now` else 409 OFFER_EXPIRED → `updateMany({where:{jobId,state:'DISPATCHING',providerId:null}, data:{state:'ACCEPTED',providerId,acceptedAt,etaMinutes,version:+1}})`, count≠1 → 409 JOB_TAKEN → same tx: `serviceJob.status='CLOSED'`, dispatch row acceptedAt, `ServiceContactReveal{userId:customer,providerId,jobId,offerId:null}`. After commit: notify customer, close other dispatch rows.

Money (recommended (a): `platform_charges` invoice per job to the provider):
- Cash + commission > 0: at settlement, one tx inserts the settlement row and `charges.issue({kind:'JOB_COMMISSION', payerUserId: provider.userId, subjectType:'ServiceJob', subjectId, idempotencyKey:'JOB_COMMISSION:<jobId>', dueAt:+14d}, tx)`. Provider pays from wallet or receipt via existing `/account/charges`. `providerDuesLimit`: open JOB_COMMISSION total above limit excludes the provider from INSTANT waves only (never OFFERS) + banner.
- Through Montra: customer pays `JOB_PAYMENT` (key `JOB_PAYMENT:<jobId>`, amount = report total); at settlement `wallet.applyEntryTx` credits provider net (`SERVICE_JOB_PAYOUT`, key `job-payout:<jobId>`), withdraw via `wallet-withdrawal.service.ts`; commission = difference, recorded on settlement row; admin REFUND credits customer wallet (`job-refund:<jobId>`).
- Not (b) wallet debit (goes negative, hides obligation) nor (c) a provider dues ledger copy of `commissions/trader-dues-ledger.ts` (large; later upgrade, settlement table can backfill it).
- Decimal end to end (`common/money.util.ts` round2/toDecimal, job currencyDecimals). commissionBase = confirmed − partsTotal (≥0) for LABOUR_AND_VISIT, or confirmed for TOTAL. Settlement exactly once: cron-locked claim `updateMany({where:{jobId,state:'PAID',settleAfter:{lte:now}}, data:{state:'SETTLED'}})`, count===1 proceeds in one tx. With 0 % + cash the settlement row is still written (stats). Commission base = amount the customer confirms; mismatch flagged; technician may dispute within the window. THROUGH_MONTRA stamped only for EGP jobs; others get DIRECT_CASH.

## 3. Geo
Now: matching unchanged (region / coversWholeCountry). Job point = job lat/lng else region centre; provider point = base lat/lng else first region centre else unknown; `geo/distance.ts` haversineKm; radiusKm > 0 drops known-farther providers, unknown kept but ranked after known. Wave order: distance, weightedRating, responseRate, fewest active jobs, id — pure `rankInstantCandidates` in `instant-policy.ts`. Later: live location (out of scope; ETA at accept covers it).

## 4. Endpoints
Customer (`ServiceJobsController`, existing guards/throttles, `PilotGate('technicians')`): `POST /service-jobs` (+lat/lng/addressLine; stamps mode, creates assignment when INSTANT; maintenance-contract category always OFFERS); `GET /service-jobs/:id` (+`instant` block; never show commission); `POST /service-jobs/:id/instant/{cancel,confirm-arrival,confirm-payment {amountPaid,method},pay {WALLET|BANK_TRANSFER},dispute,reassign (after noShowMinutes),review}`. Confirmed payments become `ServiceDeal` HIRED with amountConfirmed.
Technician (`requireProvider(…, {forOffer:true})` on accept): `GET /provider/instant/pending` (masked text via `maskText`/requesterView, region, distance, offerExpiresAt), `POST /provider/instant/:jobId/{accept {etaMinutes?},decline,en-route,arrived,cancel,dispute}`, `GET /provider/instant/active`, `GET /provider/instant/:jobId` (customer name/phone/address after accept if shareContactsAfterAccept), `PUT /provider/instant/:jobId/report`, `GET /provider/earnings?from&to`. On/off duty reuses `acceptingJobs`.
OFFERS code: `submitOffer`/`providerInbox` only when `mode==='OFFERS' || assignment.state==='FELL_BACK'` (`acceptsOffers(job)`), else 409 JOB_INSTANT.
Admin (`admin/services`; money resolution ADMIN or FINANCE): live board `GET /admin/services/instant/jobs?state&country&mismatch`, `GET …/:id` timeline, `POST …/:id/{reassign,cancel,force-arrival,force-paid,resolve-dispute {CONFIRM|ADJUST{amount}|REFUND|CANCEL, note}}`, `GET /admin/services/instant/settlements` + KPIs; disputes and JOB_PAYMENT receipts in the ops inbox.
Realtime: `JobEventsPublisher.publish(userIds, jobId, version)` after every committed transition (+ in-app notification, push metadata `providerInstantJobId` → screen `provider-instant`). Default binding no-op + polling (customer job screen 5 s in non-final states; technician pending/active 5 s in foreground). When the managed-market socket gateway is on master, bind to emit `job.updated {jobId, version}` to `user:<id>` and `admin:service-jobs` (client refetches via REST). No socket deps in PR1/PR2.
Scheduler `instant-jobs.scheduler.ts` (cron lock, reuse 15 s tick): advanceWaves, autoConfirmPayments, settleDue, noShowNudges; fallback = enqueue to all matching providers.

## 5. Screens (reuse components, no restyle)
Customer web `frontend-client/app/technicians`: location + address on request; `jobs/[id]/JobDetailClient.tsx` branches to `_ui/instant.tsx` stepper (searching → assigned card with trust badges/phone/ETA → on the way → «تأكيد وصول الفني» → report → pay (cash form prefilled / wallet-receipt via account charges UI) → rate → dispute). Customer app: same in `mobile/apps/customer/app/technicians/jobs/[id].tsx` + `src/features/services/InstantJob*.tsx`. Technician (customer app): pending card with countdown on `app/provider/index.tsx`, `app/provider/instant/[id].tsx`, `…/[id]/report.tsx` (reuse visit-log uploader), `app/provider/earnings.tsx`; web mirrors under `frontend-client/app/provider/`. Admin: `frontend-admin/app/dashboard/providers/instant` (board, 10 s refresh), `[id]`, disputes tab; dispatch section on `providers/settings/page.tsx`; nav + needs-action count.

## 6. Mode changes
OFFERS default: no assignment, mode 'OFFERS', all existing paths untouched except `acceptsOffers` (true for every existing row). Jobs keep their creation mode, payment mode and commission %. Flips only affect new jobs; fallback keeps mode INSTANT with state FELL_BACK.

## 7. Tests
Unit: state table incl. illegal moves; ranking/radius/unknown distance; waves exclude previous/declined/over-limit; Decimal commission maths (both bases, 0/2/3 decimals, parts > confirmed → 0); settleAfter; EGP-only THROUGH_MONTRA; profit-switch prerequisites. E2E `backend/test/e2e/service-jobs-instant.e2e-spec.ts`: OFFERS regression; INSTANT cash 0 % happy path (settlement row, no charge); accept race 5 providers → one 200 + four JOB_TAKEN; PROVIDER_BUSY; timeouts/waves/FELL_BACK/EXPIRED; provider cancel re-dispatch; commission>0 parallel settleDue → exactly one charge; dues limit exclusion; through-Montra pay → settlement credit once; refund; dispute blocks settlement, ADJUST; mid-flight flips; MONETIZATION_CONFIRMATION_REQUIRED before 2027-06-13.

## 8. PR split
1. PR1 — INSTANT dispatch, cash, no commission (migration: job mode/location/address, dispatch fields, provider base point, Assignment, Report, Payment; policy/state; scheduler waves/auto-confirm/no-show; customer + technician endpoints up to PAID; no-op publisher + polling; push route; customer web/app, technician app/web, read-only admin board with cancel/reassign; settings; rewrite stale BOOKING parts of `docs/SERVICES.md`).
2. PR2 — commission, settlement, disputes (settlement table, JOB_COMMISSION, settle sweep, commission/dues settings + profit-switch wiring, disputes, earnings, admin settlements/disputes, `docs/MONEY.md`).
3. PR3 — payment through Montra (+ realtime binding if the gateway merged): JOB_PAYMENT with confirm hook, SERVICE_JOB_PAYOUT enum migration, payout/refund, readiness entry. Rebase after managed-market (`CHARGE_KINDS` conflict; prefixes JC/JP).

## 9. One-button channel close (owner requirement)
Expose a `ChannelPreset` for technicians to the admin «channels control panel»: CLOSE sets `services.dispatchMode=INSTANT`, `services.jobPayment=THROUGH_MONTRA`, `services.jobCommissionEnabled=1` with `services.jobCommissionPercent=<configured>`; REOPEN restores OFFERS / DIRECT_CASH / 0. Config fields set beforehand: commission %, accept window, wave size, dispute window, dues limit. Guards: refuse CLOSE when payment details for receipts are not configured, when percent ≤ 0 with commission on, or for non-EGP countries' THROUGH_MONTRA (falls back to cash). Goes through the profit-switch confirmation and is audit-logged.

## 10. Decisions taken (owner said don't ask)
Dues limit blocks INSTANT only (default {}, suggest EG 500 when commission opens); customer's confirmed amount is the base, mismatch flagged, technician dispute within 48 h; cash auto-confirm after 72 h, no auto for through-Montra; customer reassign after 120 min no-show, no automatic penalty v1; fallback to OFFERS on; customer pays visit fee even without repair (WAIVED_IF_REPAIRED available); commission excludes parts; through-Montra EGP only; all categories except maintenance contracts; through-Montra last and optional (Montra holds money: licensing/refund exposure); polling + push enough for v1; merge managed-market first; no backfill for old OFFERS rows.

## 11. ChannelPreset detail (addendum)
- Pure `backend/src/monetization/channel-presets.ts` (+spec): `ChannelPreset {channel, labelAr/En, switches[{key, open, closed | {fromConfig}}], configKeys[], closePreconditions(eff, facts)}`; helpers `channelState` (OPEN|CLOSED|PARTIAL), `closeWrites`, `openWrites`. One `CHANNEL_PRESETS` array for every channel.
- Endpoints on `monetization.controller.ts` (ADMIN): `POST /admin/monetization/channels/:channel/close {confirmOpen?, dryRun?}` and `/open`. All writes in ONE batch through SettingsFacade → guardOwnedSettingsWrite → guardProfitSwitchWrites → upsert → resetSettingsCaches → logProfitSwitchChanges, plus activity-log `channel_closed`/`channel_reopened`.
- Technicians close preconditions (409 CHANNEL_NOT_READY with list): COMMISSION_PERCENT_ZERO, PAYMENT_DETAILS_MISSING (`getPlatformBankDetails` empty), WALLET_WITHDRAWALS_OFF (if such a flag exists), NO_INSTANT_SUPPLY; NON_EGP_ONLY = warning. Before earliestOpenDate → MONETIZATION_CONFIRMATION_REQUIRED, panel resends with typed phrases. Reopen never blocked. Button text: «يسري على الطلبات الجديدة فقط».
- Contracts/subscription only via an optional `include` toggle. Other channels: openMarket (`market.phase`, `market.featuredEnabled`, `market.mode`), used (`usedMarket.featuredEnabled`), tenders (`tenders.entryFee`; creationFee excluded); cabin/store need keys defined.
- Ship the file in technicians PR1 with keys that exist, extend in PR2/PR3.
