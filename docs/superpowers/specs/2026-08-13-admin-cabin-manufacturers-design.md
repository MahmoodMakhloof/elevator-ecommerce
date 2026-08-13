# Admin Cabin Factory Management — Design

**Date:** 2026-08-13
**Status:** Approved
**Goal:** Let the admin create and manage cabin factories from the dashboard, with the same reach admin already has over traders.

## Problem

A cabin factory is a `User` with role `CABIN_MANUFACTURER` plus a `TraderProfile` carrying
`isCabinManufacturer: true`. The role is fully implemented — catalog, pricing, quoting, orders — but
there is no way to bring a factory into existence from the admin dashboard:

- No frontend anywhere calls `POST /auth/register-cabin-manufacturer`. Creating a factory today means
  a hand-written API call.
- `UpdateTraderDto` has no `isCabinManufacturer` field, so an existing supplier cannot be promoted.
- The admin list endpoint `GET /admin/cabin/manufacturers` delegates to the **public**
  `CabinCatalogService.listManufacturers()`, which filters on `isActive: true` — admin cannot see the
  deactivated or half-configured factories that most need attention.
- A factory becomes publicly listed as soon as it is active, whether or not it has a pricing profile.
  Customers can pick it on `/design-cabin`, configure a cabin, and only then hit
  `"This manufacturer has not configured cabin pricing yet"` from
  [cabin-pricing.service.ts](../../../backend/src/cabin/cabin-pricing.service.ts).

## Non-goals

- Admin does **not** author a factory's catalog or pricing. Materials, floors, door styles and the
  pricing profile stay factory-authored (`@Roles('CABIN_MANUFACTURER')`), exactly as supplier listings
  stay trader-authored. Admin sees them read-only.
- No change to the cabin order, deposit-escrow, or commission paths.
- No promotion of an existing supplier into a cabin factory.
- `POST /auth/register-cabin-manufacturer` stays public, matching `register-trader`. Locking it to
  admin is a separate decision.

## Existing code this builds on

| Concern | Location | State |
|---|---|---|
| Factory creation (user + profile + flag) | `AuthService.registerCabinManufacturer` | Complete; wrapped, not replaced |
| Profile/status updates by admin | `TradersService.updateByAdmin` | Complete; accepts `isActive`, `isVerified`, company and contact fields |
| Admin-only cabin routes | `backend/src/cabin/cabin-admin.controller.ts` | Exists (`@Roles('ADMIN')`); gains the new routes |
| Public catalog reads | `backend/src/cabin/cabin-catalog.service.ts` | Reused; its manufacturer filter changes |
| Cabin order reads by manufacturer | `CabinOrdersService.listAllOrders({ manufacturerId })` | Complete |
| Admin trader UI to mirror | `frontend-admin/app/dashboard/traders/{page,new,[id]}.tsx` | Pattern source for the new pages |

## Data model

No migration. `publiclyVisible` is computed on read, never stored.

## Architecture

A new `CabinManufacturersAdminService` (`backend/src/cabin/cabin-manufacturers-admin.service.ts`)
holds the admin reads and the delete guard, delegating writes to the services above.
`CabinCatalogService` stays the public-read service and does not grow admin branches.

The visibility rule lives in one place, `backend/src/cabin/cabin-visibility.ts`, and is consumed by
both the public query filter and the admin read that explains *why* a factory is hidden. The frontend
renders the flags the API returns; it does not re-derive the rule.

### Routes

All under `@Roles('ADMIN')` in `cabin-admin.controller.ts`.

| Route | Purpose |
|---|---|
| `GET /admin/cabin/manufacturers?search=` | Admin list **including inactive and unverified**, newest first. `search` matches company name or account email, case-insensitive. Each row: profile summary, `isActive`, `isVerified`, `hasPricing`, counts (materials, floors, door styles, orders), `publiclyVisible`. |
| `GET /admin/cabin/manufacturers/:id` | Detail bundle: profile, pricing profile, full catalog including inactive rows, the 20 most recent cabin orders, `publiclyVisible`, `visibilityBlockers`. |
| `POST /admin/cabin/manufacturers` | Create. Delegates to `AuthService.registerCabinManufacturer`; the returned JWT is stripped from the admin response. |
| `PATCH /admin/cabin/manufacturers/:id` | Company/contact fields plus `isActive` and `isVerified`, via `TradersService.updateByAdmin`. |
| `DELETE /admin/cabin/manufacturers/:id` | Guarded hard delete. |

`GET`/`PATCH`/`DELETE` throw `NotFoundException` when the id is not a cabin manufacturer, so trader
ids cannot be driven through cabin routes.

### Visibility rule

A factory is publicly listed only when **all** hold:

```
isCabinManufacturer && isActive && isVerified && cabinPricingProfile?.isActive
```

Applied to `listManufacturers`, `getManufacturer` and `getCatalog`, so a hidden factory 404s on the
public API rather than surfacing an unquotable option. `visibilityBlockers` returns the failing
conditions as strings for the detail page (`"not verified"`, `"no active pricing profile"`,
`"deactivated"`).

Production currently lists **zero** cabin manufacturers (`GET /cabin/manufacturers` → `[]` on
2026-08-13), so this rule hides nothing that is live today.

### Delete semantics

Deletion is refused with `409 Conflict` when the factory has any `CabinOrder` or `CabinDesign` rows —
those carry money and history. Deactivation is the normal off-switch, matching how traders are
retired. When no orders or designs exist, one transaction removes catalog rows (`CabinMaterial`,
`CabinFloorOption`, `CabinDoorStyle`), the `CabinPricingProfile`, the `TraderProfile` and the `User`.

This is stricter than `TradersService.deleteTrader`, which cascades without checking. That method is
left alone; the cabin route does not call it.

## Admin UI

New nav entry **Cabin Factories** in `frontend-admin/app/dashboard/layout.tsx`, beside Cabin Orders.

| Page | Contents |
|---|---|
| `/dashboard/cabin-manufacturers` | Search, rows with Active / Verified / Pricing set / Publicly visible badges, activate-deactivate toggle, "New factory" button. |
| `/dashboard/cabin-manufacturers/new` | Same fields as `/dashboard/traders/new`: name, email, password (≥8), phone, company name, description, commercial record, tax ID, address, city, governorate. |
| `/dashboard/cabin-manufacturers/[id]` | Status card with Active/Verified toggles and the blockers list; editable company and contact info; read-only catalog and pricing panels; recent cabin orders; delete action that surfaces the 409 reason. |

API methods are added to `frontend-admin/lib/api/client.ts` alongside the existing trader methods.

## Error handling

| Case | Response |
|---|---|
| Id is not a cabin manufacturer | 404 `Cabin manufacturer not found` |
| Duplicate email on create | 409, from the existing register path |
| Invalid create payload | 400 with the field list, from `RegisterTraderDto` |
| Delete with orders or designs | 409 naming the counts that block it |
| Non-admin caller | 403 (401 anonymous), from the existing guards |

## Testing

Backend unit tests (`cabin-manufacturers-admin.service.spec.ts`, `cabin-visibility.spec.ts`):

- admin list includes inactive and unverified factories; public list excludes both, and excludes a
  factory with no active pricing profile
- `visibilityBlockers` names every failing condition
- delete refuses when orders or designs exist, and removes catalog rows when they do not
- `PATCH`/`GET` on a plain trader id → 404

E2E (`backend/test/e2e/cabin-admin.e2e-spec.ts`): admin creates a factory, it stays hidden publicly
until verified with pricing, then appears; TRADER and CUSTOMER get 403 on every new route; anonymous
gets 401.

## Rollout

Backend and admin frontend ship together; both build in the same pipeline. Deploy to `test` first,
create a factory there end-to-end, then merge to `master`. No data migration and no downtime.
