# MONTRA — SEO Audit (Phase 0)

Date: 2026-12-13 · Evidence: live HTML fetches + `frontend-client/app/{robots,sitemap}.ts`, `lib/seo/*`.

## Baseline (already strong — keep it)

- Server-rendered metadata per page, absolute canonical, OG/Twitter (`app/page.tsx`, `app/items/page.tsx`, category pages).
- `robots.ts` blocks account, checkout, signed-link (`/r/`, `/t/`) and auth pages; carefully distinguishes `/projects` from `/projects-gallery`.
- `sitemap.ts` covers static pages, services, price calculator scenarios, guides, categories (top + sub), brands (only above `MIN_INDEXABLE_PRODUCTS` — thin brand pages are noindex), blog, items, projects gallery, public traders, used market, technicians, fault codes.
- Structured data: Organization/LocalBusiness + WebSite (`SiteJsonLd`), FAQ on home, ItemList on catalogue, Product meta helpers with tests, Article on blog/guides, trader `aggregateRating` only from real ratings.
- Category pages have an intro paragraph and a server-rendered price table (unique, useful content).

No fabricated ratings, prices or stock were found in structured data.

## Issues

### S-1 · `/items` has no crawlable product links — **P1 (fixed in this branch)** — see Technical Audit T-2.

### S-2 · English is not indexable; no locale URLs for GCC expansion — **P2**

- **Evidence:** `app/layout.tsx` serves `lang="ar" dir="rtl"` statically; English is a client-side toggle on the same URL; `hreflang` lists only `ar` + `x-default`.
- **Impact:** zero English search visibility; no way to target Saudi/GCC with local currency or terminology. Deliberate today (comment in `layout.tsx` explains why cookies were removed), and correct for an Egypt-first Arabic market.
- **Solution:** when the GCC launch is real, move to path locales (`/` = ar-EG, `/sa/` = ar-SA, `/en/…`) with per-locale canonical + reciprocal hreflang. Do not launch empty regional pages (brief §6.5).
- **Verification:** each locale URL returns its own language in HTML; hreflang validates in Search Console.

### S-3 · Single large sitemap, no index — **P2**

- **Evidence:** `https://montralift.com/sitemap.xml` is ~384 KB in one file.
- **Impact:** fine under the 50k-URL / 50 MB limits now, but one slow API call (items, used, technicians) delays the whole file, and Search Console can't report coverage per type.
- **Solution:** `generateSitemaps()` split by type (static, categories, brands, items, content, used, providers).
- **Verification:** `/sitemap.xml` is an index; each child validates.

### S-4 · Inconsistent `lastmod` / `changefreq` — **P3**

- Many entries lack `lastmod`; at least one has a later date than its peers. Google ignores `changefreq`/`priority`; `lastmod` is the one that matters — emit it only when it reflects a real content change.

### S-5 · Catalogue description makes a delivery claim — **P1** — see Product Audit PR-2.

### S-6 · Contact email obfuscated by Cloudflare — **P3**

- Footer email renders as `[email protected]` without JS (Cloudflare Email Obfuscation). Organization JSON-LD should carry the real email; disable obfuscation for that element or the zone.

## Not yet done (needs data access)

Keyword architecture (brief §6.1) needs real volumes. The repo has Ahrefs-style reports in `seo_reports/` and `docs/seo/`; a connected Ahrefs/Search Console account can supply current data. No keyword volumes are invented here.
