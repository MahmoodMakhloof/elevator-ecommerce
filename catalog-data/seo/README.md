# Catalogue SEO rewrite (2026-10)

`catalog-seo-2026-10.json` is the rewritten catalogue: real manufacturer brands
(with brand-page copy), standardised product names, unique Arabic descriptions,
search titles and descriptions, and name-derived specs for 1,195 products.
It also lists the 243 products the 2026-10-01 Excel import hid, which are
re-activated.

Written by sales-engineer agents under `CONTENT_SPEC.md` (same folder): no
invented specs, no supplier/source names, no stock/price/warranty promises.

## Apply to production

Slugs are never changed (they are indexed URLs). The script is dry-run by
default and writes a JSON backup of every row before changing anything.

```bash
ssh elevator@158.220.116.112
cd /var/www/elevator-ecommerce

# 0. The deploy that ships this branch has already run the migration
#    (20261003120000_catalog_seo_fields). Take a DB backup first anyway:
~/scripts/backup-db.sh

# 1. Copy the data file into the backend container (the image has no catalog-data/)
docker cp catalog-data/seo/catalog-seo-2026-10.json elevator-backend:/app/uploads/catalog/catalog-seo.json

# 2. Dry run: read the summary (matched / missing / brands to deactivate)
docker exec elevator-backend node dist/prisma/apply-catalog-seo.js \
  --file=/app/uploads/catalog/catalog-seo.json

# 3. Apply
docker exec elevator-backend node dist/prisma/apply-catalog-seo.js \
  --file=/app/uploads/catalog/catalog-seo.json \
  --backup=/app/uploads/catalog/catalog-seo.backup.json --write
```

Expected dry-run result: ~1,195 matched, 0 duplicates. Products reported as
`missing` were deleted rather than hidden, and need re-creating separately.

The storefront caches product pages for 5 minutes and the sitemap for an hour,
so the changes show up within the hour.

## Re-generating

The source files are in the session scratchpad and aren't kept. To change
copy later, edit the product or brand in the admin (SEO fields are now
editable there) rather than re-running this file: re-running would overwrite
those edits.
