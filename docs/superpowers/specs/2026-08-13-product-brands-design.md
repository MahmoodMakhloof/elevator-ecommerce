# Product Brands — Design

**Date:** 2026-08-13
**Status:** Approved
**Goal:** Turn `Item.brand` from free text into a first-class `Brand` entity — imported with logos from the
EgyLifts manufacturer index, linked to the 1,291 production items, and fully CRUD-able from the admin dashboard.

## Problem

`Item.brand` is a nullable `String`. Nothing constrains it, nothing owns it, and nothing can be
attached to it:

- No logos. A brand cannot be shown as anything but a text label.
- No canonical spelling. Production already carries `falcon` (lowercase, hand-entered) next to
  17 pipeline-generated names, and nothing prevents the next admin from typing `Falcon `, `FALCON`,
  or `فالكون` for the same manufacturer.
- No admin surface. A brand only exists as a side effect of typing it into an item; it cannot be
  renamed, deactivated, or given a description without an `UPDATE ... WHERE brand = ...` by hand.
- No way to answer "what does this manufacturer make", because there is no row to hang a query off.

Meanwhile the source data is already clean and already in the repo — it just was never modelled.

## Non-goals

- **No storefront changes.** No brand facet on the marketplace catalog, no public `/brands` pages, no
  brand JSON-LD or sitemap entries. Items API begins returning the linked brand, but no
  `frontend-client` page changes. That is a separate task with its own spec.
- **Not cabin factories.** A `Brand` is catalog metadata describing who manufactures a part. A *cabin
  manufacturer* is a `User` with role `CABIN_MANUFACTURER` and a `TraderProfile` — an account that logs
  in, quotes, and fulfils. They are unrelated entities that happen to share the English word
  "manufacturer". See [2026-08-13-admin-cabin-manufacturers-design.md](2026-08-13-admin-cabin-manufacturers-design.md).
  Nothing in this design touches that model.
- **`Item.brand` is not dropped.** See "The `brandRef` naming compromise" below.
- No supplier-facing brand selection. `ItemRequest.brand` stays free text; suppliers keep proposing a
  brand by name and admin resolves it to a `Brand` at approval time. Wiring `ItemRequest` to `brandId`
  is deferred.
- No re-scrape of the product catalog. This reads one new page; the 1,291 items are untouched apart
  from gaining `brandId`.

## Source data

`https://egylifts.com/index.php?route=product/manufacturer` — 35 cards, each an
`<a class="image-card"><img src="..."><span>NAME</span></a>`.

Two fetch gotchas, both confirmed:

- The `/en/` variant in the original request **302-redirects between https and http forever**
  (`Location: http://...` plus `Content-Security-Policy: upgrade-insecure-requests`). `curl -L` exits 47.
  The bare path returns 200 with Arabic names, which is what we want anyway.
- Logo `<img src>` points at a 100×100 crop under `/image/cache/`. The full-resolution original is at
  the same path with `/cache` dropped and the `-{W}x{H}[wh]?` suffix removed:

  ```
  /image/cache/catalog/Manufacturers/aldar-100x100.jpg   →  4,655 B
  /image/catalog/Manufacturers/aldar.jpg                 → 41,200 B
  ```

  Verified 200 across `.jpg`, `.png`, `.jpeg`, the `-100x100w` / `-100x100h` suffix variants, and
  percent-encoded Arabic filenames. The import tries the original and falls back to the crop.

### Rows dropped (4)

Excluded by name, each with a stated reason, in the style of [exclude.ts](../../../scripts/catalog-import/exclude.ts):

| Name | Reason |
|---|---|
| `lifts,elevators,elevator,prices` | SEO keyword row, not a manufacturer (placeholder image) |
| `Elmi - Call Button - China - Circle` | product variant, not a manufacturer (placeholder image) |
| `Elmi - Call Button - China - Square` | product variant, not a manufacturer (placeholder image) |
| `مصاعد مصر - Egylifts` | the source site itself — a competitor, not a brand we list |

If any of these names stops appearing on the page, the import **fails loud** rather than silently
importing a row it used to drop.

## Why the backfill is exact, not fuzzy

This is the load-bearing fact of the whole design.

When the catalog was scraped, each product page's manufacturer field was captured as `brandAr`
([families.jsonl](../../../catalog-data/raw/families.jsonl)) and rendered to English through
`toEnglish()` in [stage7-curate.ts:24](../../../scripts/catalog-import/stage7-curate.ts#L24), backed by
the curated `BRAND_NAMES` table in [lexicon.ts:445](../../../scripts/catalog-import/lexicon.ts#L445).
That English string is what [seed-catalog.ts:185](../../../backend/prisma/seed-catalog.ts#L185) wrote
into `items.brand`.

So the brand text in production is **the manufacturer index, transliterated by a function we own**.
Running that same function over the same page reproduces the same strings byte-for-byte. Verified:

```
الجمل لمهمات المصاعد              => El Gamal Elevator Supplies         (233 rows in prod)
الغانم للمصاعد                    => El Ghanem Elevators                 (15)
المصرية الأوروبية                 => Egyptian European                   (23)
الهندسية لتصنيع قطع غيار المصاعد  => El Handasia Elevator Spare Parts    (10)
سيجما لأنظمة المصاعد              => Sigma Elevator Systems              (12)
```

Matching is therefore an equality join on a trimmed, case-folded name — not a similarity score.

### Where the lexicon is not trustworthy

Running `toEnglish()` over all 35 names exposed two failures, both in brands with **zero** products,
which is why they never surfaced before:

```
الصفا الهندسية لماكينات اللحام  =>  "El Handasia"   ← drops "الصفا" and "welding machines";
                                                       also collides with a different real brand
النور لتصنيع الكبائن            =>  ""              ← empty string
```

Per the catalog-curation rule — fail loud, never romanise — the import ships curated overrides:

| Arabic | English |
|---|---|
| `الصفا الهندسية لماكينات اللحام` | `El Safa Engineering for Welding Machines` |
| `النور لتصنيع الكبائن` | `El Nour Cabin Manufacturing` |

and **aborts** on any Arabic brand whose translation is empty or leaves unresolved tokens and has no
override. It never transliterates blindly to fill the gap.

## Data model

`Brand` is a deliberately stripped-down `Category` — same field vocabulary and conventions, no hierarchy.

```prisma
model Brand {
  id            String   @id @default(uuid())
  name          String   @unique
  nameAr        String?
  slug          String   @unique
  logo          String?
  description   String?  @db.Text
  descriptionAr String?  @db.Text
  isActive      Boolean  @default(true)
  order         Int      @default(0)
  createdAt     DateTime @default(now())
  updatedAt     DateTime @updatedAt

  items Item[]

  @@index([slug])
  @@map("brands")
}
```

`Item` gains:

```prisma
  brandId  String?
  brandRef Brand?  @relation(fields: [brandId], references: [id], onDelete: SetNull)

  @@index([brandId])
```

`onDelete: SetNull` — deleting a brand must never cascade into deleting products. The service refuses
the delete anyway (409 while items are linked); `SetNull` is the database-level backstop.

### The `brandRef` naming compromise

`Item.brand` stays as the text column, which means the identifier `brand` is taken and the Prisma
relation cannot reuse it. The relation is named **`brandRef`**, and that is what API consumers see
next to the unchanged `brand: string`:

```jsonc
{
  "brand": "EGEC",                                    // unchanged, still a string
  "brandId": "…",
  "brandRef": { "id": "…", "name": "EGEC", "nameAr": null, "slug": "egec", "logo": "…" }
}
```

This is ugly, and it is the deliberate cost of not breaking every existing read of `item.brand` across
the backend, three frontends, the chatbot tools, and the invoice templates in a single migration. The
text column is now a denormalised fallback and audit trail. A later cleanup drops it and renames
`brandRef` → `brand` in one pass, once every consumer reads the relation.

## Components

### 1. Import — `scripts/catalog-import/brands.ts`

A standalone stage in the existing pipeline, reusing its infrastructure rather than re-implementing it:
`http.ts` (1 req/sec throttle, disk cache, robots check), `lexicon.ts` (`toEnglish`), `slug.ts`
(`slugify`), and `sharp` for webp conversion.

1. Fetch the manufacturer index (bare path, not `/en/`).
2. Parse the 35 `image-card` anchors → `{ name, logoUrl }`.
3. Apply the exclusion table; abort if a listed name is absent.
4. Resolve the English `name`. Latin names pass through verbatim. Arabic names try `OVERRIDES` first,
   then `toEnglish()`; if that yields an empty string or leaves unresolved tokens, abort naming the brand.
5. `slug = slugify(name)`; abort on collision.
6. Download the logo — original URL first, cached crop on 404 — convert to webp (quality 82, matching
   [stage5-media.ts](../../../scripts/catalog-import/stage5-media.ts)), write to
   `catalog-data/media/brands/<slug>/<sha256[0:12]>.webp`.
7. Emit `catalog-data/raw/brands.curated.json` and a summary table.

Content-addressed filenames mean a re-run with unchanged logos is a no-op.

### 2. Seed — `backend/prisma/seed-brands.ts`

Cloned from [seed-catalog.ts](../../../backend/prisma/seed-catalog.ts): validate-everything-then-write,
`--image-base-url=` flag resolving relative media paths to absolute URLs, idempotent `upsert` keyed on
`slug`. Adds `Falcon` (not on the page) explicitly, so the one hand-entered item has something to link to.

Logo URLs land in the shape production already uses:
`https://api.montralift.com/uploads/catalog/media/brands/<slug>/<hash>.webp`.

### 3. Backfill — `backend/prisma/backfill-item-brands.ts`

Separate from the seeder so it can be dry-run and re-run independently.

- Match `items.brand` → `brands.name`, trimmed and case-folded, so `falcon` links to `Falcon`.
- Dry-run is the **default**: with no flags it prints the full per-brand table and writes nothing.
  Writing requires an explicit `--write`.
- **Refuses to write** if any non-NULL `items.brand` value fails to match and is not on the
  known-unlinkable list (currently just `Elevators — Egylifts`). A new unmatched brand means the data
  drifted and a human should look, not that a row should be silently skipped.
- Never overwrites a `brandId` that is already set.

Expected outcome, computed from the current production table:

| Bucket | Rows |
|---|---|
| Linked to a brand | **1,111** |
| `brand IS NULL` — stay NULL | 179 |
| `Elevators — Egylifts` — known-unlinkable, stays NULL | 1 |
| **Total** | **1,291** |

`Elevators — Egylifts` is **not** mojibake — `HEX(brand)` is `…E28094…`, a clean UTF-8 em dash
(U+2014). No text repair is needed; the row simply keeps its text and gets no `brandId`.

### 4. API — `backend/src/brands/`

Mirrors [categories](../../../backend/src/categories/) exactly — same guard decorators, same service shape,
same DTO conventions.

| Route | Guard | Notes |
|---|---|---|
| `GET /brands` | `@Public()` | `_count.items`; `?includeInactive=true` for admin |
| `GET /brands/:id` | `@Public()` | |
| `POST /brands` | `@Roles('ADMIN')` | slug auto-derived from `name`, overridable |
| `PATCH /brands/:id` | `@Roles('ADMIN')` | |
| `DELETE /brands/:id` | `@Roles('ADMIN')` | **409** while any item is linked |

`ItemsService` changes: accept `brandId` on create/update (validated to exist), `include` `brandRef` on
reads, and support `?brandId=` on the admin item list.

### 5. Admin UI — `frontend-admin/app/dashboard/brands/`

Cloned from the categories pages (`page.tsx` 176 lines, `new` 300, `[id]/edit` 293):

- **List** — logo thumbnail, name / nameAr, slug, item count, active badge, order; sorted by item count.
- **Create / edit** — name, nameAr, slug (auto-filled from name, editable), description ×2, logo upload
  through the existing `POST /upload/image`, `isActive`, `order`.
- **Delete** — confirmation dialog; renders the 409 as "N items still use this brand" rather than a raw error.
- Sidebar entry next to Categories, and a brand `<select>` on the admin item create/edit form.

## Error handling

| Case | Behaviour |
|---|---|
| Manufacturer page unreachable / markup changed → 0 cards parsed | Import aborts non-zero, writes nothing |
| An excluded name no longer on the page | Import aborts — the blocklist has gone stale |
| Arabic brand with no override and no clean translation | Import aborts, names the brand |
| Logo original 404s | Falls back to the 100×100 crop; logs it |
| Logo undecodable by `sharp` | Brand imported with `logo: null`; listed in the summary |
| Slug collision | Import aborts |
| Backfill finds an unmatched non-NULL brand | Refuses to write, prints the offending values |
| Delete a brand with items | `409`, no write |
| `brandId` pointing at a missing brand | `400` from the items DTO validation |

## Testing

| Layer | Coverage |
|---|---|
| Import (unit) | Saved HTML fixture in `scripts/catalog-import/__fixtures__/` — asserts 35 parsed, 4 excluded, 31 emitted, the two overrides applied, original-URL derivation across all extension variants. A change to their markup fails a test instead of silently yielding zero brands. |
| Lexicon (unit) | Every Arabic-named brand that has products — El Gamal, El Ghanem, Egyptian European, El Handasia, Sigma — reproduces its exact production string through `toEnglish()`. This is the assertion that protects the backfill. |
| Brands service (unit) | CRUD, slug derivation, slug collision, delete-with-items 409, `includeInactive`. |
| Backfill (unit) | Case-folded matching, refusal on unmatched, never overwriting an existing `brandId`, dry-run writes nothing. |
| E2E | Real MySQL (port 3307), per the existing framework: admin-only writes, public reads, 401/403 shape, item create with `brandId`, `?brandId=` filter. |

## Rollout

1. Merge migration + code; CI green.
2. Run the import locally; review `brands.curated.json` and the 32 logos by eye.
3. Deploy backend (migration applies on boot).
4. Copy `catalog-data/media/brands` into the production uploads volume, alongside the existing
   `catalog/media/products` (457 dirs, 40 MB) — same procedure as
   [catalog-data/README.md:209](../../../catalog-data/README.md#L209).
5. `seed-brands` with `--image-base-url=/uploads/catalog`. Verify 32 rows and that logos load.
6. `backfill-item-brands --dry-run`. Confirm the table reads 1,111 / 179 / 1.
7. Backfill for real. Re-verify counts.
8. Spot-check the admin dashboard: list, create, edit, blocked delete.

Each step is independently reversible: the migration is additive, the seed is an idempotent upsert, and
the backfill only ever sets `brandId` — no existing column is written.

## Appendix — the 32 brands

Item counts are the expected backfill result, from the current production `items` table.

| # | name | nameAr | slug | items |
|---|---|---|---|---|
| 1 | EGEC | — | `egec` | 450 |
| 2 | El Gamal Elevator Supplies | الجمل لمهمات المصاعد | `el-gamal-elevator-supplies` | 233 |
| 3 | Mega-Electric | — | `mega-electric` | 98 |
| 4 | OTAK | — | `otak` | 72 |
| 5 | Vitoria Elevators | — | `vitoria-elevators` | 60 |
| 6 | Star Tek | — | `star-tek` | 32 |
| 7 | ALDAR Factory | — | `aldar-factory` | 31 |
| 8 | Almotaheda Electronic System | — | `almotaheda-electronic-system` | 28 |
| 9 | Egyptian European | المصرية الأوروبية | `egyptian-european` | 23 |
| 10 | Elite | — | `elite` | 21 |
| 11 | El Ghanem Elevators | الغانم للمصاعد | `el-ghanem-elevators` | 15 |
| 12 | Sigma Elevator Systems | سيجما لأنظمة المصاعد | `sigma-elevator-systems` | 12 |
| 13 | KAS | — | `kas` | 11 |
| 14 | El Handasia Elevator Spare Parts | الهندسية لتصنيع قطع غيار المصاعد | `el-handasia-elevator-spare-parts` | 10 |
| 15 | SANCH | — | `sanch` | 9 |
| 16 | Artronic | — | `artronic` | 4 |
| 17 | Falcon | — | `falcon` | 1 |
| 18 | Ultimatrue | — | `ultimatrue` | 1 |
| 19 | Aurora | — | `aurora` | 0 |
| 20 | DoorLife | — | `doorlife` | 0 |
| 21 | Doorlift | — | `doorlift` | 0 |
| 22 | El Nour Cabin Manufacturing | النور لتصنيع الكبائن | `el-nour-cabin-manufacturing` | 0 |
| 23 | El Safa Engineering for Welding Machines | الصفا الهندسية لماكينات اللحام | `el-safa-engineering-for-welding-machines` | 0 |
| 24 | HAS | — | `has` | 0 |
| 25 | Horse Power | هورس باور | `horse-power` | 0 |
| 26 | Marazzi | — | `marazzi` | 0 |
| 27 | mitsubishi shanghai egypt - SEME | — | `mitsubishi-shanghai-egypt-seme` | 0 |
| 28 | montanarigiulio | — | `montanarigiulio` | 0 |
| 29 | Monteferro | — | `monteferro` | 0 |
| 30 | SICOR | — | `sicor` | 0 |
| 31 | Top Elevators | توب للمصاعد | `top-elevators` | 0 |
| 32 | United Elevators | — | `united-elevators` | 0 |

**14 brands import with zero products.** That is expected — they are real manufacturers EgyLifts
indexes whose products either were not scraped or were dropped by
[exclude.ts](../../../scripts/catalog-import/exclude.ts) (El Safa makes welding machines, which the
catalog excludes as "not an elevator part"). They arrive `isActive: true` and ready; admin can
deactivate any that should not show.

Names are imported **verbatim as the source displays them** — including the awkward
`montanarigiulio` and `mitsubishi shanghai egypt - SEME`. Editorialising them at import time would be
guesswork; renaming them is exactly what the admin CRUD is for.
