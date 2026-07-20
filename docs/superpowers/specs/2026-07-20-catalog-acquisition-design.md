# Catalog Acquisition Pipeline — Design

**Date:** 2026-07-20
**Status:** Approved, pending implementation plan

## Goal

Acquire the full elevator spare-parts catalog from `egylifts.com`, clean and
enrich it (bilingual copy + SEO metadata), download and risk-tag its media, and
emit an Excel workbook plus a media directory that can seed the Montra
production database.

## Scope

**In scope:** scraping, cleaning, AI enrichment, media acquisition, the Excel
workbook, and a seeder script that loads the workbook into the database.

**Explicitly out of scope (follow-up project):** adding `slug`, `metaTitle`, and
`metaDescription` columns to the `Item` model, and rendering `generateMetadata`
+ Product JSON-LD on item detail pages.

This boundary matters. Today `Item` (`backend/prisma/schema.prisma:978`) has no
slug and no meta fields, and `frontend-client/app/items/` has no
`generateMetadata` — so item pages currently emit **zero** SEO metadata.
Page-level SEO therefore cannot be achieved by this project alone. The workbook
carries every SEO column now so that the follow-up project is a pure
schema + rendering change with no data regeneration.

## Source analysis

The source is an **OpenCart** store. It publishes a complete `sitemap.xml`,
which is a far better entry point than crawling the category listing page.

| Property | Value |
| --- | --- |
| Product URLs | ~5,995 (5,250 SEO-slug + 745 id-only) |
| Categories | 46 nodes, 7 roots, 3 levels deep |
| Distinct image URLs | 863 |
| Source language | Arabic only |
| Prices | Present, rendered as `EGP 350` in `class*="price"` spans |
| `robots.txt` | Contains only the content-signals boilerplate comment block — no `Disallow`, no `content-signal` values. No crawl restriction is declared. |

Two findings shape the design:

1. **Only 863 images serve ~6,000 products.** Images are heavily shared across
   variants (every wire gauge uses one photo). The media set is small, and
   external image sourcing is genuinely needed.
2. **Most of the ~6,000 products are variants, not distinct parts**
   (`wire 0.5mm`, `0.75mm`, `1mm`…). Generating independent copy for each is
   both expensive and produces near-duplicate text, which search engines
   penalize.

## Decisions

| Decision | Choice | Rationale |
| --- | --- | --- |
| Catalog scope | All ~6,000 products, family-grouped copy | Full catalog without duplicate-content penalty or 6,000 redundant generations |
| Languages | Arabic + English, Arabic primary | Egyptian buyers search Arabic; English fills the non-null `name` column and captures brand/model-number search |
| Image sourcing | Download all, tag origin + reuse risk | Full media now, auditable and filterable before go-live |
| Prices | Excel reference columns only | Scraped prices are a competitor's *retail* price, not your supplier cost — wiring them into `SupplierListing.supplierPrice` would distort commission math |
| Project scope | Data artifacts + seeder | Seeding is what validates the data against the real schema |
| Categories | Full parent/child tree | `Category.parentId` already models arbitrary depth |

### Note on copyright

The 863 source images are a direct competitor's property, and web-search images
are typically owned by the manufacturer or the shop that photographed them.
Textual specifications (amperage, dimensions, materials) are facts and carry no
such restriction; photographs do. Every image row therefore records
`sourceUrl`, `originType`, and a `reuseRisk` rating so low-risk images can be
selected at seed time and risky ones swapped before go-live, without re-running
the scrape.

## Deliverable layout

```
catalog-data/
  excel/montra-catalog.xlsx      # Categories, Products, Images, Families, Report
  media/
    products/<family-slug>/01.webp    # sourced from egylifts
    external/<family-slug>/01.webp    # web-sourced
  raw/                           # gitignored: HTML cache + intermediate JSONL
scripts/catalog-import/          # pipeline source
backend/prisma/seed-catalog.ts   # workbook -> database
```

Image cells in the workbook hold paths **relative to `catalog-data/`** (e.g.
`media/products/guide-rail-9mm/01.webp`) so the directory is portable to the
production host unchanged.

## Architecture — seven resumable stages

Each stage reads the prior stage's file output and writes its own. Any stage can
be re-run in isolation. This is a hard requirement, not a convenience: a
~6,000-page crawl will be interrupted.

| # | Stage | Responsibility | Output |
| --- | --- | --- | --- |
| 0 | Discover | Parse `sitemap.xml`; crawl the 46 category URLs to build the full tree | `urls.json`, `category-tree.json` |
| 1 | Fetch | Rate-limited, `robots.txt`-checked, retrying, resumable crawl | `raw/pages/*.html` |
| 2 | Parse | HTML → structured records | `products.raw.jsonl` |
| 3 | Group | Cluster variants into families; detect brand and variant axis | `families.jsonl` |
| 4 | Enrich | AI copy per family, specialized per variant | `products.enriched.jsonl` |
| 5 | Media | Download, hash-dedupe, WebP-convert, risk-tag, external search | `media/`, `images.jsonl` |
| 6 | Emit | Build the workbook | `montra-catalog.xlsx` |

### Stage 3 — family grouping (the core idea)

Clusters `لفة سلك 0.5 مم` / `0.75 مم` / `1 مم` into one family
`elec-wire-roll` with variant axis `gauge`. Stage 4 then writes **one** rich
bilingual description per family; each variant inherits it with its own spec
values injected, plus a uniquely generated meta title and description.

Result: ~600–800 AI generations instead of ~6,000, and no two product pages
carry byte-identical text.

Family grouping is **derived, never persisted**. `Item` stays flat — this
project introduces no schema change.

## Workbook schema

**Categories** — `id, slug, name, nameAr, description, descriptionAr,
parentSlug, level, order, image`.
The full 3-level tree. `parentSlug` resolves to `parentId` at seed time, which
keeps the sheet human-editable.

**Products** — grouped by concern:
- Identity: `slug, sku, sourceUrl, sourceProductId`
- Content: `name, nameAr, description, descriptionAr`
- Classification: `brand, categorySlug, familySlug`
- Structured: `specifications` (JSON), `images` (JSON array of relative paths)
- SEO: `metaTitle, metaTitleAr, metaDescription, metaDescriptionAr, keywords`
- Pricing reference: `scrapedPriceEGP, scrapedAt`

**Images** — `path, sha256, sourceUrl, originType, reuseRisk, width, height,
usedByFamilies`.

**Families** — the grouping audit trail, so clustering can be inspected and
corrected by hand.

**Report** — row counts, parse failures, missing images, validation warnings.

## Error handling

Failures never abort a run. Bad pages are written to `failures.jsonl` with a
reason and URL, and surface as counts in the Report sheet. Content hashing means
re-running Media re-downloads nothing already on disk. Stage 4 validates every
AI generation against a schema and retries on mismatch, so partially-written
rows never reach the workbook.

## Seeder

`seed-catalog.ts` reads the workbook, validates it against the live Prisma
schema **before** mutating anything, then upserts categories parent-first
followed by items.

The destructive path is behind an explicit `--wipe` flag plus a typed
confirmation, and **refuses to run when orders or supplier listings reference
the items it would delete** — a production wipe must not silently orphan real
transaction history.

Nothing in this project writes to `SupplierListing`. Prices are reference data
only.

## Verification

1. Validate the emitted workbook against the Prisma schema.
2. Run the seeder against the test MySQL instance on port 3307.
3. Assert row counts, category-tree integrity (no orphans, no cycles), and that
   every image path in the workbook resolves to a real file.

## Known limitations

- **The crawl is long.** At a polite ~1 req/sec, Stage 1 alone is ~1.5–2 hours,
  before AI enrichment. This is not a single quick run.
- **Image coverage will be incomplete.** With only 863 distinct source images
  for ~6,000 products, many families will lack a usable image even after
  external search. The Report sheet enumerates exactly which ones; expect a real
  gap rather than full coverage.
