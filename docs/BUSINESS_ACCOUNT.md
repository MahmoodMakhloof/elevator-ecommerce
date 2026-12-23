# Business account: one identity, two roles, a team

Reorg phase 3, items 3 and 4 (`docs/MASTER_PLAN.md` §4). Code: `backend/src/business/`.

## 1. Model

A business is a `TraderProfile` row (the same row suppliers and cabin factories always used).
Nothing was split or moved; the capability set lives on the row:

| Column | Meaning |
|---|---|
| `isSupplier` (new, default true) | receives store sub-orders, open-market part requests, supply tenders |
| `isCabinManufacturer` (existing) | receives cabin orders |

Both may be true: one account, both roles. `User.role` (`TRADER` / `CABIN_MANUFACTURER`) is untouched and
still gates the existing role-based endpoints; the capability set drives the new inbox.

`BusinessMember` (`business_members`): `businessId`, `userId?`, `invitedPhone?` (E.164), `role` (OWNER | SALES |
ACCOUNTS), `status` (INVITED | ACTIVE | REMOVED), `invitedById`, `invitedAt`, `joinedAt`, `removedAt`.
`@@unique(businessId, userId)` and `@@unique(businessId, invitedPhone)`; removal is soft (row kept).

Migration `20261205100000_business_account_team` (new folder, no old migration edited) adds the table and
column and backfills, idempotently: manufacturer accounts get `isCabinManufacturer = true`, `isSupplier = false`;
every business gets exactly one OWNER member (its account user, ACTIVE). Businesses created later get the OWNER
row on first team access (`ensureOwner`); the guard never depends on the row (the account user is the owner).

## 2. Who is acting: `BusinessGuard`

`@BusinessActionRequired('<action>')` on a handler + `BusinessGuard` (after `JwtAuthGuard`):

1. The account user (has `traderProfile`) acts as OWNER of that business.
2. Anyone else acts through an ACTIVE `SALES`/`ACCOUNTS` membership; `X-Business-Id` names the business
   (default: oldest active membership). An owner naming another business is a member there, never its owner.
3. Role is read from the database on every request (removal is immediate). Deactivated business or user = 403.
4. **Default-deny**: no decorator, unknown action, unknown role, ADMIN, no membership = 403.

## 3. Permission matrix (`business-permissions.ts`, tested cell by cell)

| Action | OWNER | SALES | ACCOUNTS |
|---|:-:|:-:|:-:|
| `team.read`, `inbox.read` | ✓ | ✓ | ✓ |
| `team.manage` (invite, re-role, remove) | ✓ | | |
| `requests.respond` (requests, offers, orders) | ✓ | ✓ | |
| `catalog.write` (listings, prices) | ✓ | ✓ | |
| `money.read` (dues, invoices) | ✓ | | ✓ |
| `money.confirm` (record cash received for an order) | ✓ | | ✓ |
| `money.write` (pay dues, bank details, payouts, withdrawals) | ✓ | | |
| `profile.write` | ✓ | | |

Member access on the owner endpoints (`@MemberAccess`, security review 2026-12-06): `POST /sub-orders/:id/confirm-cash-payment`
is `money.confirm` (not SALES); `POST /traders/me/sections` and `PATCH /traders/me/sections/:id/toggle` (coverage) are owner-only like the rest of the profile;
`GET /traders/me/analytics` drops every revenue/amount figure for a member without `money.read` (SALES);
`GET /traders/me` and `GET /trader/market/plan` answer members with a member-safe projection (no WhatsApp link,
tax ids, owner contact, wallet balance or subscription payments). Every non-GET a member makes through an owner
endpoint is recorded in `business_member_actions`; the owner reads it at `GET /business/team/activity`.

Money writes stay owner-only by construction: the existing money endpoints (`/trader/commissions/invoices/:id/pay`,
`pay-from-held`, `PATCH /traders/me`) are role-gated to `TRADER`/`CABIN_MANUFACTURER`, and a member's own account
is a plain customer, so a member can never reach them (e2e asserts 403). There are no trader payout or wallet
withdrawal endpoints today (the wallet is the customer's).

## 4. Invites

`POST /business/team/invite {phone, role: SALES|ACCOUNTS}` (owner). The phone is normalised to E.164.
- Number already has an account: linked at once, status INVITED; becomes ACTIVE when they accept
  (`POST /business-invitations/:id/accept`) or next sign in by OTP.
- No account: a pending invite (`userId` null). On the first OTP sign-in with that number
  (`PhoneAuthService.verify` → `BusinessTeamService.bindInvites`) the invite binds and activates. The business
  audience (which refuses unknown numbers) lets an invited number create its account.
- OWNER is never assignable and never changeable; max 10 live members; duplicates 409; the owner's own number 409;
  admins refused. A removed member can be re-invited (row reused).

## 5. Endpoints

| Endpoint | Action |
|---|---|
| `GET /business/me` | inbox.read: business, my role, capabilities |
| `GET /business/inbox?page&limit<=50&status=NEW|ACTIVE|DONE|CLOSED&kind=PART_ORDER|PART_REQUEST|CABIN_ORDER|TENDER` | inbox.read |
| `GET /business/inbox/counts` | inbox.read |
| `GET /business/money/invoices` | money.read |
| `GET /business/team`, `POST /business/team/invite`, `PATCH|DELETE /business/team/:memberId` | team.read / team.manage |
| `GET /business/team/activity?page&limit<=50` | team.manage (owner): members' writes through owner endpoints, newest first, `{items:[{member:{userId,name,phone,role,status}, kind, action, method, path, entityId, createdAt}], total, page, limit}` |
| `GET /business-invitations`, `GET /business-invitations/memberships`, `POST /business-invitations/:id/accept` | signed-in user |
| `GET /admin/business/:id/team` | ADMIN, read-only, includes removed members |

## 6. Unified inbox

Four sources merged into one common shape `{id, kind, sourceId, reference, title, status, bucket, createdAt,
deadline, link}` (no customer identity, no money, no margin). Store orders (PART_ORDER) also carry an optional
`preview: {name, nameAr, image, quantity, lines}` (the first line of the order and how many lines it has; `null` when the
catalogue item is gone), so the row names and shows what was ordered:

| Kind | Source | Needs |
|---|---|---|
| PART_ORDER | `SubOrder` of the business | isSupplier |
| PART_REQUEST | `PartRequestDispatch` (not declined) + request | isSupplier |
| CABIN_ORDER | `CabinOrderAssignment` + order | isCabinManufacturer |
| TENDER | joined `TenderParticipant` (kind TRADER) | isSupplier |

`bucket` is the common status: NEW (needs an answer), ACTIVE, DONE, CLOSED (mapping tables in
`business-inbox.service.ts`). A source without the capability is skipped. Paging merges each source's newest
`page*limit` rows (exact for any page; limit capped at 50). Scope is the business id from the guard, never the request.

## 7. Surfaces

| Surface | Done |
|---|---|
| Trader portal | `/dashboard/inbox`, `/dashboard/team` (ar/en) |
| Business app | «الصندوق» and «الفريق» tabs, both modes (`src/features/business/`; team tab owner-only; ar/en) |
| Admin | read-only «الفريق والصلاحيات» card on the trader detail page |

## 8. Known limits (follow-ups)

- A delegated member signs in by phone OTP and is a plain customer account: the business app routes it to
  `unsupported` (mode logic is foundation code) and the portal signs in by e-mail only. Members therefore reach the
  new `/business/*` API, but there is no member-facing shell yet. Making SALES act on the existing
  request/offer/order endpoints needs those controllers to resolve the business through `BusinessGuard`.
- The invitee is not notified (no push/WhatsApp message on invite); the owner tells them.
- New profiles get their OWNER row lazily (first team access), not at creation.

## Team notifications (seller/ops audit, v9)

Business notices (`notification.traderId = business`) fan out by role
(`backend/src/business/notice-audience.ts`):

| Class | Examples | Who |
|---|---|---|
| work | new requests, reveals, sub-orders, returns, cabin offers/orders, item requests, tenders | OWNER + SALES |
| money | invoices, dues, payments, balance, statements, payouts, market plan | OWNER + ACCOUNTS |
| owner | account standing, verification, settings, anything unclassified | OWNER only |

A producer can force the class with `metadata.audience`.

- **Push**: the central mirror (`open-market/notification-push.service.ts`) pushes the owner, then
  the ACTIVE bound members of the matching roles, each in their own locale. New part-request
  pushes from the open-market dispatcher also reach SALES members.
- **In-app**: `GET /notifications`, `/notifications/unread-count`, `PATCH /notifications/:id/read`,
  `PATCH /notifications/mark-all-read` accept `X-Business-Id` from a delegated member
  (`@MemberAccess('inbox.read')`): the member sees the business's notices their role works on
  (from the latest 300), never the owner's personal (userId) notices. Read state is shared by the
  team (one row per notice). Without the header a member keeps their personal inbox.
