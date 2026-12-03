# Trust profile (ملف الثقة)

One profile per user, aggregated across the markets (MASTER_PLAN phase 3, item 5). It is a **read service**: it queries
the markets' own tables, no new table and no denormalised copy.

Backend: `backend/src/trust/` (`trust-policy.ts` pure rules, `trust-profile.service.ts` aggregator, `trust.controller.ts`).
Specs: `trust-profile.service.spec.ts` (unit), `test/e2e/trust-profile.e2e-spec.ts`.

## Sources

| Block | Read from | Rule |
|---|---|---|
| Open-market rating | `reviews` where `traderId` = the user's trader and `orderId`/`itemId` are null | `aggregateRatings` (hidden and excluded reviews out, each customer once). Store order/item reviews are **never** read. |
| Services rating | `service_provider_reviews` of the user's provider profile | same `aggregateRatings` |
| Used-market rating | `used_seller_reviews` (seller = user) | same `aggregateRatings` |
| Tender ratings | `tender_reviews` (bidder = user) | count only: they are already mirrored into the open-market / services ratings, so they are not added to the overall average |
| Overall | count-weighted mean of the three market ratings | |
| Verifications | `users.loginPhoneVerifiedAt`, `trader_profiles.isVerified` (active trader), `users.proType` + `proVerifiedAt`, pending `customer_verifications` (admin only) | |
| Confirmed deals | `market_deals` BOUGHT (OPEN by `traderId`, USED by `sellerUserId`), `service_deals` HIRED, tenders where the user's bid is the awarded one | self-reported by the buyer («اشتريت؟»), as everywhere else |
| Reports | `market_reports`, `service_reports`, `used_reports` against the user (trader / provider / seller, their listings, or `targetUserId`) | public count = **upheld** only (resolved with an action other than NONE); open and dismissed never count publicly |
| Badges | `VERIFIED`, `CONFIRMED_DEALS` (>= 3), `TOP_RATED` (>= 5 ratings, avg >= 4.5) | `trust-policy.ts` |

## Privacy

Public view (`toPublic`) carries: display name (same rule as the used market: company/trader name, else first name),
kind, member-since, verification flags (booleans), ratings per market, deal counts per market, upheld-report count, badges.

Never public: phone, email, reporter ids, report notes and reasons, open reports, mutes and hides, buyer-side history,
customer trust status, not-counted reviews, company-to-customer tender ratings. A market where the user is muted or hidden
(open market, services, used) contributes nothing publicly, matching that market's own pages. Disabled and anonymised
accounts are 404.

Store anonymity (suppliers are anonymous to customers): store reviews and sub-orders are not read. `GET /trust/trader/:traderId`
resolves only for a trader who sent at least one open-market offer (open-market traders are named in offers); a store-only
supplier id returns 404. User ids of store suppliers are not exposed anywhere, so `/trust/:userId` cannot be reached for them.
Provider profiles are public directory entries, so `GET /trust/provider/:providerId` is allowed (hidden providers 404).

## Endpoints

| Method | Path | Auth | Returns |
|---|---|---|---|
| GET | `/trust/:userId` | public | privacy-safe profile |
| GET | `/trust/provider/:providerId` | public | same, by directory provider id |
| GET | `/trust/trader/:traderId` | public | same, by open-market trader id |
| GET | `/trust/me` | signed in | my own profile exactly as the public sees it |
| GET | `/admin/trust/:userId` | ADMIN | full profile: report rows (reporter, note, status, action), moderation state, not-counted reviews, buyer-side deals |

## Surfaces

| Surface | Where |
|---|---|
| Storefront | `TrustCard` on `/technicians/[id]` (by provider id) and `/used/seller/[id]` |
| Trader portal | sidebar «ملف الثقة» → `/dashboard/trust` (own profile; traders and factories); `TrustCard` also on the used seller page |
| Admin | «ملف الثقة» section on `/dashboard/users/[id]` (`TrustSection`) |
| Customer app / business app | Deferred (see FEATURE_MATRIX): the endpoints are ready (`/trust/provider/:id`, `/trust/me`, `/trust/:userId`) |

`components/trust/TrustCard.tsx` is the same file in frontend-client and frontend-trader (it rides the used-market adapter and
reuses `StarsView`, `Pill`, `card`).
