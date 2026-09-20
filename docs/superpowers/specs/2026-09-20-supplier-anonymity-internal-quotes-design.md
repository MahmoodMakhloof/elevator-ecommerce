# Supplier Anonymity & Internal Quotations — Design

**Date:** 2026-09-20
**Status:** Designed. Not implemented.
**Scope:** Remove supplier identity from every customer-facing surface, and move the RFQ
award decision from the customer to Montra.

## Problem

Montra sells itself to customers as the counterparty: the customer buys from Montra, and
Montra sources. The product does not behave that way. Today the customer:

- browses a "موردون موثوقون" directory of named suppliers on the home page;
- picks the winning RFQ offer themselves, and sees the winner's company name, city and
  verification badge the moment the project is awarded;
- sees which supplier fulfilled each sub-order of a marketplace order;
- is handed a delivery note printing **معلومات المورد** — the supplier's company name *and
  email address* (`backend/src/delivery-notes/delivery-notes.service.ts:1605`);
- rates that named supplier by name after delivery.

Two things follow. The customer learns exactly who to call next time, so the platform is a
directory that can be walked around once. And the "Montra sourced this for you" promise is
contradicted by the UI on every order.

`backend/src/projects/project-privacy.ts` already fights half of this battle: pre-award
offers are anonymised to "Offer A / Offer B" and internal supplier costs are stripped from
every non-admin read. But it deliberately unlocks identity post-award
(`isProjectRevealed`), and it only governs the projects module. Everything else leaks.

## Decisions

Settled during brainstorming, 2026-09-20:

1. **The customer sees exactly one quotation, branded Montra.** No A/B/C comparison, no
   curated tiers. The customer accepts or rejects.
2. **Montra selects the supplier, and may set the customer price.** Admin reviews the
   internal offers and publishes a quote whose price may differ from the offer's computed
   markup.
3. **Identity is stripped at the API boundary, not in the UI.** A name the client never
   receives cannot leak through devtools.
4. **Five surfaces in scope:** home directory, marketplace sub-orders, project offers and
   awarded supplier, cabin orders, and supplier reviews.
5. **Reviews stay trader-keyed internally.** The customer rates "Montra"; the score still
   lands on the fulfilling trader, because admin needs that signal to award well.
6. **Generic trust copy stays.** "موردون معتمدون", "250+ موردين" advertise that suppliers
   are vetted without naming one. Still true, still sells.

### Why not frontend-only hiding

Deleting the UI that renders supplier names is an afternoon's work and achieves nothing
durable: the names still ship in every JSON response, `GET /traders` still enumerates the
full directory to anonymous callers (`backend/src/traders/traders.controller.ts:32`), and
the customer-accessible delivery note still prints the supplier's email. Confidentiality
that a network tab defeats is decoration.

### Why not make Montra the vendor of record in the schema

Moving the trader linkage out of `Order`/`SubOrder` into internal-only fields would be the
strongest guarantee, but it migrates the tables the settlement, commission and ledger paths
read from, days after a production hardening pass landed. Same user-visible outcome as the
boundary approach, materially more risk.

## Part 1 — The anonymity boundary

**Rule:** supplier identity never crosses into a customer-bound payload.

`project-privacy.ts` is promoted to `backend/src/common/supplier-privacy.ts`, exporting a
shared `stripSupplierIdentity(payload)` alongside the existing offer helpers, which are
re-exported so the projects module compiles unchanged.

| Surface | Today | After |
|---|---|---|
| `GET /orders/:id` sub-orders | `trader.companyName` (`frontend-client/app/orders/[id]/page.tsx:498`) | `trader` omitted; rendered as "الشحنة ١" |
| `GET /projects/:id` | `assignedTrader` + `projectOrders[].trader` revealed post-award | never revealed |
| `GET /projects/:id/offers` | anonymised pre-award, revealed after | `403` for non-admin; customers read `GET /projects/:id/quote` instead |
| `GET /delivery-notes/:id/html` | **معلومات المورد**: company name + email | renders Montra's details on the customer copy; supplier details remain on the TRADER/ADMIN copy |
| `GET /cabin-orders/*` | `manufacturer.companyName` | omitted for customers |
| Notifications | "accepted by {companyName}" (`notifications.service.ts:166`) | "تم قبول طلبك" |
| `GET /traders`, `/traders/:id`, `/traders/slug/:slug` | `@Public()` | `@Roles('ADMIN')` |

`isProjectRevealed` keeps its job for BOM detail and per-line prices — those unlock on award
as before. Only identity stops unlocking. `supplierTotalPrice` stripping is unchanged; it
protects margin and is already correct.

### Enforcement test

One e2e sweep drives a complete customer journey — browse, order, project, delivery,
review — capturing every response body the customer receives, and asserts that none contains
any seeded trader's `companyName`. This is the test that catches the surface this document
missed.

## Part 2 — The quote lifecycle

Confirming the BOM generates offers *internally* instead of showing them:

```
DRAFT ──confirm BOM──▶ PENDING_QUOTES ──admin publishes──▶ QUOTED ──accept──▶ ORDERED
                       "جاري تجهيز عرض                      one Montra
                        السعر من Montra"                     quote card
```

`ProjectStatus` already carries `PENDING_QUOTES` and `QUOTED`; today they are barely driven
(only `project-orders.service.ts:416` writes `QUOTED`). No enum migration is needed — the
states simply start being used.

`POST /projects/:id/generate-offers` becomes admin-only and fires automatically on BOM
confirm. `frontend-client/components/projects/OfferList.tsx` stops being a customer
component; its comparison UI moves to admin.

### New model

Admin can publish a price that differs from the offer's computed markup. That is a money
decision and needs a trail, so the published quote is a row, not a field:

```prisma
enum ProjectQuoteStatus {
  PUBLISHED
  ACCEPTED
  REJECTED
  SUPERSEDED
}

model ProjectQuote {
  id              String             @id @default(uuid())
  projectId       String
  offerId         String             // the internal offer being fulfilled
  supplierCost    Decimal            @db.Decimal(19, 4)  // snapshot of offer.supplierTotalPrice
  customerPrice   Decimal            @db.Decimal(19, 4)  // what the customer is shown
  deliveryDays    Int
  status          ProjectQuoteStatus @default(PUBLISHED)
  note            String?            @db.Text
  rejectionReason String?            @db.Text
  publishedById   String             // admin user
  publishedAt     DateTime           @default(now())

  project     Project       @relation(fields: [projectId], references: [id], onDelete: Cascade)
  offer       SupplierOffer @relation(fields: [offerId], references: [id])
  publishedBy User          @relation(fields: [publishedById], references: [id])

  @@index([projectId])
  @@index([offerId])
  @@map("project_quotes")
}
```

The opposite side of each relation must be declared too: `quotes ProjectQuote[]` on
`Project`, on `SupplierOffer`, and on `User` (named, to avoid colliding with the existing
`User` relations).

Re-quoting supersedes rather than edits, so a rejected quote and its replacement both stay
on the record. A project has at most one quote in `PUBLISHED` or `ACCEPTED` at a time; this
is enforced in the service transaction, not by a partial index, because MySQL has none.

### Endpoints

Admin:
- `GET /admin/projects/:id/offers` — full internal offers: supplier identity, cost,
  customer price, and the resulting margin per offer.
- `POST /admin/projects/:id/quote` — `{ offerId, customerPrice, deliveryDays, note? }`.
  Supersedes any existing `PUBLISHED` quote and sets the project to `QUOTED`.

Customer:
- `GET /projects/:id/quote` — the active quote, or `null` while `PENDING_QUOTES`.
- `POST /projects/:id/quote/accept`
- `POST /projects/:id/quote/reject` — `{ reason }`. Returns the project to `PENDING_QUOTES`.

`POST /projects/:id/accept-offer` keeps its route and its concurrency guard but loses its
`offerId` body; it resolves the single `PUBLISHED` quote. This preserves
`projects.accept-offer.race.spec.ts` as a genuine regression test of the award race rather
than rewriting it.

### Publish guardrails

The publish step is the one place a human types a price.

1. `customerPrice < supplierCost` is refused — Montra would pay to fulfil.
2. Margin below a configurable floor warns and requires explicit confirmation. The floor
   lives in the settings registry alongside the deposit rules.
3. Publishing requires `bomConfirmedAt`.
4. Publishing is refused once a `ProjectOrder` exists for the project.

Composite offers need no special handling: the quote points at the composite offer and award
still fans out into one `ProjectOrder` per supplier. The customer sees one price over it.

## Part 3 — Client, reviews, verification

### Client app

- **Home** — delete `HomeContent.tsx:688-786`, the `/traders` fetch at `app/page.tsx:64`,
  the `featuredTraders` prop, and the `home.suppliers` translation keys. Pure deletion.
- **Project page** — the offer-comparison and accepted-supplier cards
  (`app/projects/[id]/page.tsx:388-540`) collapse into one quote card with three states:
  preparing, quote offered, accepted.
- **Marketplace order** — sub-orders render as "الشحنة ١، الشحنة ٢".
- **Project-order page, cabin-orders, `PrintProjectTemplate`** — vendor blocks removed; the
  printed quote shows Montra as issuer.

### Reviews

The customer sees one form per order: "قيّم تجربتك مع Montra". The backend keeps writing one
`Review` row per fulfilling trader — which is what the schema and
`reviews.service.ts:130-162` already expect — applying the submitted rating to each.
`updateTraderRating` is untouched, so the signal admin uses when awarding stays intact.

**Known imprecision:** on a multi-supplier order, one score lands on every supplier in it, so
a good supplier can be marked down for a bad one's delay. This is accepted because the rating
is now internal — it informs admin's award, it is not published — and admin retains
per-sub-order detail. The per-shipment variant ("الشحنة ١ / الشحنة ٢", each mapping to a
different trader invisibly) is a drop-in replacement if this proves too blunt.

### Verification

- **Unit:** `stripSupplierIdentity`; all four publish guardrails.
- **E2E:** the leak sweep from Part 1; full lifecycle including reject → re-quote → accept;
  the existing award race spec, adapted to the new body.
- **Playwright:** the customer project journey end to end.

## Migration

Projects currently in `QUOTED` have generated offers but no `ProjectQuote`, so after deploy
their owners would see an empty quote card. The migration moves every non-`ORDERED` project
that has generated offers back to `PENDING_QUOTES`, placing it in admin's queue to publish.
Projects already `ORDERED` are untouched.

Note that owners of already-awarded projects have seen their supplier's name. Nothing
retracts that; the change is forward-looking.

## Out of scope

- Restructuring the trader portal, which is unaffected — suppliers keep seeing their own
  orders exactly as today.
- Internal supplier performance scoring from operational metrics (on-time, cancellation,
  return rates). Ratings remain the award signal for now.
- Removing generic "verified suppliers" trust copy.
