# Geography — one system (reorg phase 1, workstream 1A)

Owner decision (2026-12): **one geography**. `Country` (table `geo_countries`) and
`Region` (table `regions`) are the single source of truth for every surface.
Egypt's 27 governorates are Regions under `EG`. Every country carries its
commercial config from day one, even though only Egypt is live.

Migration: `backend/prisma/migrations/20261203100000_geo_unified` (additive + backfill).

---

## 1. Target model

```
Country (geo_countries, PK code ISO2)
  ├─ open market:   isEnabled, proDocs, timezone, weekendDays
  ├─ commerce:      currency, currencyDecimals, vatRate, storeEnabled,
  │                 paymentMethods (JSON list), defaultLocale ("ar"|"en"),
  │                 dialCode, mobilePattern, phoneMinLength, phoneMaxLength
  └─ Region (regions)            ← governorate / emirate / wilaya
        ├─ latitude, longitude, ordersEnabled (store ships here), isActive
        └─ Section (sections)    ← DELIVERY ZONE, 1:1 via sections.regionId (unique)
              ├─ SectionDistance  (shipping-estimate distances)
              ├─ TraderSection    (trader coverage)
              ├─ ServiceCoverage  (service fees per governorate)
              └─ Order/SubOrder destination/source, TraderProfile.pickupSectionId
```

There is no City model (cities stay free text).

**Why Sections stay:** they are the shipping/coverage join target of orders,
sub-orders, trader coverage, service coverage and the cached distance matrix.
Re-pointing all of those to `regionId` is a large, risky change to the money path
(shipping estimate, sub-order fulfilment) and gains nothing in phase 1. So a
Section is now *the delivery zone of a region*:

- Region is the source of truth for names, coordinates, `isActive` and `ordersEnabled`.
- `GeoService.syncZone()` mirrors every region edit into its zone, and creates the
  zone for a store-country region that has coordinates (admin: "إنشاء منطقة توصيل").
- The legacy `PATCH /sections/:id` still works and mirrors `ordersEnabled`/coordinates
  back to the region, so the two never disagree.
- `SectionCountry` (table `countries`) is **deprecated**: matched to `Country` by `code`;
  GeoService creates a row only when it has to create a zone.

### Commercial config (per country)

| Field | Meaning | Default |
|---|---|---|
| `currency`, `currencyDecimals` | ISO 4217 + minor units | seed |
| `vatRate` | VAT %, store prices are VAT-inclusive; client invoices use it (EG) | seed |
| `dialCode` | ITU dial code (read-only: code constant) | seed |
| `mobilePattern` | national mobile regex (`^…$`, no trunk 0); null → code default | backfilled from `countries.data.ts` |
| `phoneMinLength`/`phoneMaxLength` | national number length bounds | backfilled |
| `paymentMethods` | store checkout methods (`BANK_TRANSFER`, `CASH_ON_DELIVERY`) | EG `["BANK_TRANSFER"]`, others `[]` |
| `storeEnabled` | parts store open (existing column) | EG only |
| `defaultLocale` | default UI language | `ar` |

`GeoService` pushes each stored `mobilePattern` into `common/phone/international-phone.ts`
(`setCountryMobilePattern`) on every cache refresh, so **every** `parsePhone()` —
including DTO validators for OTP sign-in and partner applications — follows the
admin's config.

---

## 2. API (geo service is the only geography API)

Public:

| Method | Path | Notes |
|---|---|---|
| GET | `/geo/countries[?all=true]` | now also `mobilePattern`, `phoneMinLength`, `phoneMaxLength`, `paymentMethods`, `defaultLocale` |
| GET | `/geo/countries/:code/regions[?ordersEnabled=true]` | each region: `ordersEnabled`, `sectionId` (its delivery zone). `ordersEnabled=true` = checkout list |
| GET | `/geo/countries/:code/commerce` | `{code, currency, currencyDecimals, vatRate, paymentMethods, storeEnabled, defaultLocale}` |
| GET | `/geo/delivery-zones?country=EG&ordersEnabled=true` | drop-in for `GET /sections`: `{id (section id), regionId, name, nameAr, countryCode, countryId, latitude, longitude, isActive, ordersEnabled}` named after the region |
| POST | `/geo/validate-phone` `{country, phone}` | `{e164, countryCode, national}` or 400 `INVALID_PHONE` with `dialCode/minLength/maxLength` |
| GET | `/geo/detect` | unchanged |
| GET | `/public/payment-options?country=EG` | methods narrowed to the country's `paymentMethods` (empty when its store is closed) + `country` {currency, vatRate…} |

Admin (`/admin/geo`, role ADMIN):

| Method | Path | Notes |
|---|---|---|
| GET/PATCH | `countries[/:code]` | PATCH also takes `currency, mobilePattern, phoneMinLength, phoneMaxLength, paymentMethods, defaultLocale` (validated in `geo/commerce.ts`) |
| GET/POST | `countries/:code/regions` | list now has `ordersEnabled, latitude, longitude, sectionId, addressesCount, tradersCount, coverageTradersCount`; POST takes optional `latitude, longitude, ordersEnabled` |
| PATCH/DELETE | `regions/:id` | PATCH takes `ordersEnabled, latitude, longitude` too and syncs the zone; DELETE refuses (409) a region with requests, addresses, traders or a zone |
| POST | `regions/:id/zone` | create/refresh the delivery zone (store country + coordinates required) |
| GET | `delivery-zones` | all zones incl. inactive |
| GET/PATCH | `legacy-sections[/:id]` | sections the migration could not link, with a suggested region; PATCH `{regionId}` links (one zone per region) |
| POST | `backfill-regions` | maps remaining `governorate` texts → `regionId` (also nightly, `GeoBackfillCron` 03:17 Cairo) |

Deprecated (kept one phase for old app builds): `GET/POST/PATCH/DELETE /sections*`,
`/sections/countries*`, `/sections/by-country/:id`. Trader coverage endpoints
`/traders/me/sections*` keep section ids (= zone ids from `/geo/delivery-zones`).

---

## 3. Migration & backfill (`20261203100000_geo_unified`)

Additive only — nothing dropped or renamed.

1. `geo_countries`: + `mobilePattern`, `phoneMinLength`, `phoneMaxLength`, `paymentMethods`, `defaultLocale`; backfilled from `countries.data.ts`.
2. `regions`: + `latitude`, `longitude`, `ordersEnabled`; Egypt coordinates seeded (same points as the old Sections seed).
3. `sections.regionId` (unique, FK SET NULL). Matched by Arabic name, then English name, through a temporary alias table built from region names + `REGION_ALIASES` (`geo/region-match.ts`: Fayoum→Faiyum, Menofia→Monufia, Sharkia→Sharqia, Matruh→Matrouh…). Two sections naming one region: the lowest id is linked, the other is left for the admin. Linked regions then take the zone's coordinates and `ordersEnabled`.
4. `regionId` (FK SET NULL, indexed) added to `trader_profiles`, `addresses`, `completed_projects`, `service_requests`, `maintenance_subscriptions`; backfilled from the `governorate` text (traders by their `countryCode`, others EG; service requests from their section first).
5. Temporary tables dropped.

Not covered on purpose: `quote_requests` and other legacy systems being archived
by workstream 1D (project awarding/offers/quotes/project orders, item pricing
requests, old per-item assignment). `partner_applications`, `part_requests`,
`service_jobs`, `tenders`, `service_contracts`, `used_*` already carry `regionId`.

SQL matching is exact (case-insensitive collation); the JS matcher (`regionKey`) also
ignores hamza/taa-marbuta forms, "محافظة"/"governorate", `al/el` articles and spacing.
Whatever SQL missed is picked up by `POST /admin/geo/backfill-regions` / the nightly cron.

### Deprecated, removal planned for phase 2
- `governorate` text columns (stay as display snapshots; writers should send `regionId`).
- `TraderProfile.city/governorate/country` texts.
- `SectionCountry` (`countries` table) and the `/sections` controller.
- Sections as a separate concept: phase 2 can move `TraderSection`, `ServiceCoverage`,
  `SectionDistance`, `Order.destinationSectionId`, `SubOrder.*SectionId` to `regionId`
  and archive `sections` (rename to `archive_sections`, never drop). Not done now
  because it touches checkout/shipping/fulfilment money paths.

---

## 4. Inventory (before → after)

### Backend
| Area | Used | Now |
|---|---|---|
| `geo/*` (GeoService, controller, countries.data) | Country/Region | + commerce config, zones, region matching, backfill, admin CRUD; `commerce.ts`, `region-match.ts`, `geo-backfill.cron.ts` |
| `sections/*` | SectionCountry/Section/SectionDistance/TraderSection | deprecated; update mirrors to Region |
| `shipping/shipping-cost.service.ts`, `shipping-estimate.service.ts` | Section + SectionDistance | unchanged (zone ids) |
| `orders/orders.service.ts`, `checkout-fingerprint.util.ts`, `dto/create-order.dto.ts` | `destinationSectionId`, `governorate` text | unchanged (zone id = `/geo/delivery-zones` id) |
| `geo/store-countries.ts` | Section → SectionCountry.code → Country.storeEnabled | unchanged (codes match) |
| `sub-orders/*`, `common/supplier-address.util.ts` | source/destination sections | unchanged |
| `service-requests/service-coverage.service.ts` | ServiceCoverage per section | unchanged; `service_requests.regionId` added |
| `traders/traders.service.ts` | TraderSection, pickupSectionId, governorate text | + `regionId` resolved on profile update (picked or from text) |
| `users/users.service.ts` (addresses) | governorate text | + `regionId` (picked, checked, or resolved from text) |
| `settings/payment-options.service.ts` | global methods | per-country `paymentMethods` via `?country=` |
| `payments/invoice*.ts` | `VAT_PERCENTAGE` constant 14 | client invoice VAT from `geo_countries.vatRate` (EG); shipping invoice still the constant |
| open-market, providers, service-jobs, tenders, used-market, partner-applications, verification | Country/Region already | unchanged |
| maintenance, completed-projects, cabin manufacturers, delivery-notes, reviews, analytics | governorate text | unchanged writers; `regionId` via backfill/cron (cabin manufacturer address stays text) |
| `admin/admin.service.ts`, `superadmin/targets/trader-purge.target.ts` | sections | unchanged |

### frontend-admin
| Page | Before | Now |
|---|---|---|
| `/dashboard/countries`, `/countries/[code]` | Country, regions (name/order/active) | + commercial config card, region coordinates / store shipping / delivery zone, legacy-section linking, backfill button |
| `/dashboard/sections*`, `/dashboard/service-coverage` | Section CRUD, ServiceCoverage per section | removed 2026-12-24 (the same regions are edited in `/countries/[code]`); old links redirect to `/countries/EG` (`frontend-admin/lib/nav/legacy-redirects.ts`) |
| traders/new, completed-projects, cabin-manufacturers | governorate free text | unchanged (backend resolves regionId) — phase 2: region select |
| nav | — | palette entry `geo-egypt` → `/countries/EG` |

### frontend-client
| Where | Before | Now |
|---|---|---|
| `app/checkout/page.tsx` | `/sections?ordersEnabled`, fallback `/sections/countries/all` | `/geo/delivery-zones` (legacy fallback kept); saved address matched by `regionId`; saves `regionId` |
| `lib/catalog/server.ts` (governorate count) | `/sections` | `/geo/delivery-zones` |
| `components/join/JoinForm.tsx` | free text | Egypt region select from `/geo` (text fallback), sends `regionId` |
| `components/market/CountryRegionPicker.tsx`, tenders, used, technicians, provider profile | geo already | unchanged |
| services booking `StepAddress.tsx` | service coverage list (sections) | unchanged (coverage is per zone) |
| `lib/i18n/labels.ts` | EN→AR label map incl. governorates | unchanged (display only) |

### frontend-trader
| Where | Before | Now |
|---|---|---|
| `app/dashboard/settings/page.tsx` | `/sections` for pickup; governorate free text | `/geo/delivery-zones` for pickup; governorate select from the same list |
| coverage (`/traders/me/sections`) | section ids | unchanged ids |

### mobile
| Where | Before | Now |
|---|---|---|
| `core/api/geo.ts` | countries, regions, detect | + `commerce()`, `deliveryZones()`, `regions(code, {ordersEnabled})`, commerce fields on `Country`, `ordersEnabled/sectionId` on `Region` |
| `core/api/store.ts` `shippingSections` | `/sections` | `/geo/delivery-zones` (same shape + `regionId`); `SavedAddress/SaveAddressInput.regionId` |
| `core/api/trader.ts` `allSections` (coverage) | `/sections` | `/geo/delivery-zones` mapped to `CoverageSection` |
| customer `shop/checkout.tsx`, `addressForm.ts` | match saved address by name | by `regionId` first; saves `regionId` |
| customer market `PlacePicker`, `RegionChips` | geo | unchanged |
| business `(auth)/join.tsx` | free text | region chips from `/geo` (text fallback), sends `regionId` |
| business `trader/coverage.tsx`, `provider/edit.tsx`, `trader/market-settings.tsx` | sections / geo | coverage now via geo zones; others unchanged |

### Remaining hard-coded money/geo (phase 2)
`'EGP'` literals in orders/offers/admin/shipping-estimate/bom-estimate/provider
subscriptions, `formatEGP` in invoice HTML, shipping invoice VAT, and
`VAT_PERCENTAGE` in the chat knowledge card. They are correct while only Egypt's
store is open; switch them to `GeoService.commerce(code)` when a second store
country opens. `formatCountryMoney()` in `geo/commerce.ts` is the server helper.
