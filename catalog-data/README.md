# Catalog Data

Elevator spare-parts catalog scraped from egylifts.com on 2026-07-21, then
**curated** on 2026-07-23: non-parts removed, every name retranslated, and the
whole catalogue re-filed against a hand-authored bilingual taxonomy.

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
| Categories | 52 (9 roots + 43 leaves, hand-authored) |
| **Products** | **1,291** |
| Source rows | 1,472 |
| — dropped as non-parts | 50 |
| — collapsed as duplicates | 131 |
| Part families | 822 |
| Unique images | 1,282 |
| Products without an image | 0 |
| Products without a brand | 180 |
| Products left uncategorized | 0 |
| Crawl failures | 7 fetch, 1 media |

## Curation (Stage 7)

Three modules decide what ships, and all three **fail the build rather than
degrade silently** — an unknown Arabic word or an unclassifiable product aborts
`catalog:curate` instead of reaching the storefront.

**`lexicon.ts` — naming.** `glossary.ts` romanised anything it did not know, so
unknown words shipped as `Hjr Sarwkh 9 Bwsa - Kydas German` and category names
as `Qta Ghyar`. The lexicon covers all 672 Arabic tokens in the corpus, matches
multi-word compounds first (`باب خارجي` is a *landing door*, not an "external
door"; `كنترول طعام` is a *dumbwaiter controller*), and reports anything left
over. Names render head-noun-first with qualifiers after an em dash:

> `باب HAS تركي 70 سم - فورجيه - شمال - أبيض`
> → `Door HAS Turkish 70 cm — Wrought Iron, Left Opening, White`

**`exclude.ts` — what is not a part.** 50 rows dropped: labour services
(installation, repair, surveys, engineering drawings, maintenance
subscriptions), equipment rentals, diesel generators, welding machines, and site
tools (grinder discs, drill bits, scaffolds). Hilti *anchor bolts* are kept —
they are a real rail fixing — while Hilti *drill bits* are not.

**`taxonomy.ts` — where it goes.** The crawled OpenCart tree was discarded: it
mixed contactors with circuit breakers in one node and left 165 products
uncategorised. Products are classified from their Arabic name, so the result is
consistent regardless of where the source filed them.

Re-run curation after any lexicon or taxonomy change:

```bash
npm run catalog:curate && npm run catalog:emit && npm run catalog:test
```

### Brand spellings inferred rather than confirmed

Latinised from Arabic without a manufacturer source to check against; correct in
`BRAND_NAMES` in `lexicon.ts` if any is wrong. `Fair` (فاير), `Bendolini`
(بردليوني / بندليوني), `Boka` (بوكا), `Papa Giulio` (بابا جوليو), `Sheeta`
(شيتا), `Akis` (أكيش), `Chikerton` (شيكرتون), `Ultimatro` (ألتيماترو), `M. Taha`
(مطه). Two vocabulary guesses are also worth a second opinion: `صاروخ` is
rendered *Machined* and `زور` *Spring-Loaded*.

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

### Brands

Product manufacturers are a separate, independently runnable stage. They come
from the source's manufacturer index rather than from product pages:

```bash
npm run catalog:brands                              # scrape → catalog-data/brands.json + media/brands/
cd backend
npm run prisma:seed:brands -- --image-base-url=/uploads/catalog
npm run prisma:backfill:item-brands                 # dry run: prints the per-brand table, writes nothing
npm run prisma:backfill:item-brands -- --write
```

`brands.json` is committed (unlike `raw/`), so a deploy seeds without
re-scraping. Re-running the scrape is safe: logo filenames are content-addressed
and the seeder upserts on `slug`.

**The backfill matches on the name, not on a similarity score.** `items.brand`
holds a string `toEnglish()` produced from the source's manufacturer field, and
the brand import runs that same function over that same index — so linking is an
equality join, case- and whitespace-folded. It **refuses to write** if any
non-null brand text matches no brand: that means the two sides have drifted and
a human should look. Add the brand, or add the text to `KNOWN_UNLINKABLE` in
`backfill-item-brands.ts` if it should stay unlinked.

Both the scrape and the seed are fail-loud in the same spirit: an Arabic brand
name the lexicon cannot render aborts the run rather than being transliterated
into a name that would match nothing. Fix it in `BRAND_NAMES`
(`scripts/catalog-import/lexicon.ts`) or `NAME_OVERRIDES`
(`scripts/catalog-import/brands.ts`).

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
npm run catalog:curate     # filter, retranslate, re-file; aborts on an unknown word
npm run catalog:emit
npm run catalog:test       # 103 unit tests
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
  description — so Stage 7 *authors* copy from each product's own cleaned name,
  brand and category. The text is real, bilingual and unique per product, but
  reads as formulaic. An LLM pass over `stage7-curate.ts`'s `describeEn` /
  `describeAr` would improve it; no re-scrape needed.

- ~~English names lean on transliteration~~ — **fixed by Stage 7.** Every Arabic
  token in the corpus now has a lexicon entry, and an unknown one aborts the
  build rather than being romanised. See *Curation* above.

- ~~165 products are uncategorized~~ — **fixed by Stage 7.** Every product is
  classified, and an unclassifiable one aborts the build. There is no
  `uncategorized` bucket any more.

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
