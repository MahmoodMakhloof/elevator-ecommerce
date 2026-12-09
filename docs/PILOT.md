# Pilot scope (المرحلة التجريبية)

Run a pilot in a few areas with a few sections, without touching code. Admin: **العمليات ← المرحلة التجريبية** (`/dashboard/pilot`).

Nothing set = every section open everywhere (a fresh install behaves as before).

## Settings

| Key | Shape | Meaning |
| --- | --- | --- |
| `pilot.hiddenSections` | JSON array of `market`, `store`, `technicians`, `tenders`, `used`, `projects`, `studio` | Hidden from the web (header, drawer, footer, home cards, sitemap), the customer app home and the business app showcase/shortcuts. Creating in them is refused with `403 PILOT_SECTION_CLOSED` and a friendly message. |
| `pilot.regions` | JSON `{ countryCode: regionId[] }` | `{}` = open everywhere. A listed country with `[]` = all its governorates. A listed country with ids = those governorates only. A country not listed = outside the pilot. |

Both keys are edited on the pilot page (they are read-only on the unified settings screen).

Example: Greater Cairo only, three sections:

```json
pilot.hiddenSections = ["tenders", "used", "projects", "studio"]
pilot.regions = { "EG": ["<cairo id>", "<giza id>", "<qalyubia id>"] }
```

## Enforcement

`backend/src/ops/pilot.guard.ts` (global guard) runs only on endpoints marked `@PilotGate(section)`:

| Section | Endpoint |
| --- | --- |
| market | `POST /market/requests`, `POST /market/requests/batch` (also used by `/l/request`) |
| technicians | `POST /service-jobs` |
| store | `POST /orders` |
| tenders | `POST /tenders` |
| used | `POST /used/listings`, `POST /used/wanted` |
| studio | `POST /cabin/designs/:id/submit` |

The area check reads `countryCode` / `regionId` from the request body. A request without a region is let through (the field is optional on most forms). Outside the pilot the answer is `403 PILOT_OUT_OF_AREA` with `waitlist: true`; the web request forms show the waitlist card (`components/pilot/WaitlistCard.tsx`), and so does the customer app (part request, «اطلب فني»: `mobile/apps/customer/src/features/pilot/WaitlistCard.tsx`). The trader portal reads the same scope (`lib/pilot.ts`): a closed section's entry points for new business (store listings and item requests, tenders, used, market, the cabin catalogue) leave the sidebar and their pages show the «not for your role» note. Orders already placed (store orders, returns, cabin orders with a deposit held) always stay reachable, so suppliers and factories can still ship, refund or deliver them.

The settings are read with a 30 s cache and **fail open**: if they cannot be read, nothing is closed.

## Waitlist

`POST /public/pilot/waitlist` (anonymous, 5/min): country, optional region/city, phone, section. One row per phone and country (`pilot_waitlist_leads`). Admin list, «تم التواصل», CSV export on the pilot page; the count also shows in «طابور الموافقات».

Public scope for clients: `GET /public/pilot` (no personal data).
