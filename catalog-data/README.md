# Catalog Data

Elevator spare-parts catalog scraped from egylifts.com on 2026-07-21, cleaned,
enriched with bilingual copy and SEO metadata, and packaged for seeding.

## Contents

| Path | What it is |
| --- | --- |
| `excel/montra-catalog.xlsx` | Five sheets: Categories, Products, Images, Families, Report |
| `media/products/<family-slug>/<sha12>.webp` | Images sourced from egylifts (content-addressed) |
| `media/external/<family-slug>/<sha12>.webp` | Externally sourced images (currently empty — see gaps) |
| `raw/` | Intermediate pipeline output. Gitignored, safe to delete. |

Image cells in the workbook hold paths **relative to this directory**, so the
folder can be copied to the production host unchanged.

## Counts

| Metric | Value |
| --- | --- |
| Categories | 50 (46 crawled + 3 synthesized ancestors + `uncategorized`) |
| Root categories | 8 |
| **Products** | **1,401** |
| Source rows before duplicate collapse | 1,472 |
| Part families | 822 |
| Unique images | 1,282 |
| Products with a price | 1,401 (100%) |
| Products without an image | 23 |
| Products without a brand | 215 |
| Products left uncategorized | 165 |
| Crawl failures | 7 fetch, 1 media |

The store's own search reports ~1,485 products, which corroborates this count.

## Sheets

**Categories** — `slug, name, nameAr, description, descriptionAr, parentSlug,
level, order, image, sourcePath`. `parentSlug` resolves to `parentId` at seed
time, so the sheet stays human-editable.

**Products** — identity (`slug, sku, sourceUrl, sourceProductId`), content
(`name, nameAr, description, descriptionAr`), classification (`brand,
categorySlug, familySlug`), structured (`specifications`, `images` — both JSON),
SEO (`metaTitle, metaTitleAr, metaDescription, metaDescriptionAr, keywords`),
and pricing reference (`scrapedPriceEGP, sourceStock, scrapedAt`).

**Images** — `path, sha256, sourceUrl, originType, reuseRisk, width, height,
usedByFamilies`.

**Families** — the variant-grouping audit trail, so clustering can be inspected
and corrected by hand.

**Report** — counts and gaps, including every metric in the table above.

## Seeding

**1. Stage the images where the API serves them.** The backend serves
`backend/uploads` at `/uploads` (`backend/src/main.ts`), and `uploads/` is
gitignored, so the media has to be copied on each host:

```bash
mkdir -p backend/uploads/catalog
cp -R catalog-data/media backend/uploads/catalog/
```

**2. Seed, telling the seeder where those files are served from:**

```bash
cd backend
npm run prisma:seed:catalog -- --image-base-url=/uploads/catalog
npm run prisma:seed:catalog -- --image-base-url=/uploads/catalog --wipe   # guarded + confirmed
```

`--image-base-url` (or `CATALOG_IMAGE_BASE_URL`) rewrites the workbook's
relative paths into URLs the storefront can load — the frontend uses
`item.images[0]` directly as an image `src`, so seeding without it leaves every
product on the placeholder image. Point it at a CDN origin instead if you serve
media from one. The rewrite is idempotent and leaves absolute URLs alone.

**Products seed unpriced on purpose.** Nothing is written to `SupplierListing`;
suppliers list these items themselves. Unpriced items render as
"السعر عند الطلب / Price on request" with a quote CTA rather than EGP 0.00 —
see `isUnpriced()` in `frontend-client/lib/utils.ts`.

`--wipe` refuses to run when any `OrderItem` or `SupplierListing` references
existing items, and additionally requires typing `WIPE CATALOG`. Validation runs
in full before any database mutation, so a bad workbook aborts having written
nothing.

Verified end-to-end against MySQL 8 on port 3307: **1,401 of 1,401 items
created**, 50 categories, 8 roots, 0 supplier listings touched. Re-running the
seed creates 0 additional rows, so it is idempotent.

Images are content-addressed (`media/<scope>/<family>/<sha256[0:12]>.webp`), so
identical bytes are stored once and shared, and no two distinct images can ever
occupy the same path.

## Regenerating

```bash
npm run catalog:discover   # sitemap + category tree + listings
npm run catalog:fetch      # ~4,000 product pages at 1 req/sec (~80 min, resumable)
npm run catalog:parse
npm run catalog:group
npm run catalog:enrich     # template provider; set GEMINI_API_KEY for AI-authored copy
npm run catalog:media      # ~25 min, content-hash deduped
npm run catalog:emit
npm run catalog:test       # 78 unit tests
node --import tsx --test scripts/catalog-import/__tests__/workbook-integrity.test.ts
```

Every stage reads the previous stage's file and writes its own, so any stage can
be re-run in isolation. The HTTP cache in `raw/pages/` means re-running never
re-requests a page.

## Known gaps

- **Prices are reference data.** `scrapedPriceEGP` is a competitor's *retail*
  price, not your supplier cost. Nothing is written to `SupplierListing`;
  wiring these in as supplier prices would distort the commission model.

- **Image rights.** All 1,282 images are tagged `reuseRisk: high` in the Images
  sheet — they are the source site's own photography. Filter or replace them
  before go-live. The sheet records `sourceUrl` and `originType` per image so
  this can be audited without re-running the scrape.

- **No external images.** Web-search sourcing needs a search API key this
  project does not have. Stage 5 reads an optional
  `raw/external-candidates.json` (`{ familySlug: [url, ...] }`) if you supply
  one; absent that, `media/external/` stays empty.

- **Copy is template-generated.** The source ships no usable descriptions — the
  description tabs are empty and every product shares one boilerplate meta
  description — so Stage 4 *authors* copy from each product's own facts via an
  Arabic→English domain glossary. The text is real and unique per product but
  reads as formulaic. Set `GEMINI_API_KEY` and re-run `npm run catalog:enrich`
  to regenerate it as AI-authored prose; no re-scrape needed.

- **English names lean on transliteration.** The glossary covers ~150 domain
  terms and all 22 brands, but an unrecognised Arabic word is romanised
  letter-by-letter (readable, not polished). Extend `GLOSSARY` in
  `scripts/catalog-import/glossary.ts` and re-run `catalog:enrich` to improve it.

- **165 products are uncategorized.** They appear in no browsable category and
  had no variant sibling to inherit one from. They seed under the
  `uncategorized` category rather than being dropped.

- **SEO columns are not consumed yet.** `slug`, `metaTitle` and
  `metaDescription` are in the workbook but `Item` has no such columns and
  `frontend-client/app/items/` has no `generateMetadata`. Adding those is the
  intended follow-up project; the data is ready for it.

## Production bootstrap

`backend/prisma/bootstrap-production.ts` resets a production database to real
data only. It deletes all transactional data, every supplier and supplier
listing, all non-admin users, and the old catalog — then seeds this workbook.

It **preserves** existing ADMIN users with their credentials, plus system and
company settings and shipping geography (Country / Section / SectionDistance).
It aborts if the wipe would leave zero admins, and creates **zero** suppliers:
real suppliers sign up and list items themselves, so every product seeds
unpriced.

```bash
# On the VPS, inside the backend container/directory:
mkdir -p uploads/catalog && cp -R /path/to/catalog-data/media uploads/catalog/

npm run prisma:bootstrap:production -- \
  --yes-wipe-production \
  --image-base-url=/uploads/catalog
# then type: RESET PRODUCTION
```

Add `--non-interactive` to skip the typed prompt in CI (the
`--yes-wipe-production` flag is still required).

Rehearsed end-to-end against a database seeded with the full dummy dataset
(13 users / 6 traders / 113 listings / 43 items):

| | before | after |
| --- | --- | --- |
| admin users | 2 | **2** (password hashes intact) |
| other users | 11 | 0 |
| traders / listings | 6 / 113 | **0 / 0** |
| items / categories | 43 / 13 | **1401 / 50** |
| system + company settings | 17 / 10 | **17 / 10** (preserved) |
| sections / countries | 27 / 1 | **27 / 1** (preserved) |
