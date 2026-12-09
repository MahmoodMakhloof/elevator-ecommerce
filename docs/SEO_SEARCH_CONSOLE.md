# Google Search Console (concierge item 6)

Admin page **«بحث جوجل (SEO)»** (`/dashboard/seo`) pulls Google Search Console data every day and answers two questions:

1. **«الصفحات اللي بتجيب عملاء»** — per page: clicks, impressions, average position from Google, next to the **requests, sign-ups and confirmed deals** attributed to that landing page (attribution channel `SEO`, see `docs/ANALYTICS.md`; a deal = a BOUGHT `market_deals` row on the request).
2. **«كلمات عندنا فيها ظهور ومالهاش صفحة كويسة»** — queries with real visibility (`seo.minImpressions`) whose best page is weak: only the home page shows up (`HOME_ONLY`), the best page ranks worse than `seo.poorPosition` (`POOR_POSITION`), or it is on the first page but few click, CTR under `seo.lowCtrPct` (`LOW_CTR`).

Without the keys the feature is simply **off**: the page shows what is missing, the cron does nothing, nothing is logged as an error.

## Keys (owner steps — GitHub only, never in the repo or in chat)

1. Google Cloud → create a project (or use one) → enable **Google Search Console API** → IAM → Service accounts → create one → Keys → add key → **JSON**. Keep the file private.
2. Search Console → your property → Settings → Users and permissions → add the service account's e-mail (`…@…iam.gserviceaccount.com`) as **Restricted** (read-only is enough).
3. GitHub → Settings → Secrets and variables → Actions:
   - **Secret** `GSC_SERVICE_ACCOUNT_JSON`: the JSON file **base64-encoded** (`base64 -w0 key.json`) — or pasted on one line. (Base64 avoids quoting problems in the server `.env`.)
   - **Variable** `GSC_SITE_URL`: `sc-domain:montralift.com` for a Domain property, or `https://montralift.com/` for a URL-prefix property.
4. Run the **Build and Deploy** workflow (the deploy writes both into the server `.env` and recreates the backend).
5. Open `/dashboard/seo` → «اسحب آخر 30 يوم» for the first backfill. After that the cron keeps it fresh.

The same deploy step now also carries `META_PIXEL_ID` (Variable), `META_CAPI_TOKEN` (Secret) and, for the storefront build, the Variable `NEXT_PUBLIC_META_PIXEL_ID`.

## How it works

- `backend/src/growth/search-console.client.ts`: service-account JWT (RS256, `webmasters.readonly`) → access token → `searchAnalytics.query` for **one UTC day** at a time, dimensions `date, page, query`, top 5 000 rows by clicks per day, final data only. No Google SDK: plain `fetch`.
- `SearchConsoleService.dailyPull` runs at **04:20 Cairo time** (cron-locked), re-reading the last 4 final days (data lags ~2 days and late corrections happen). A failing day is logged in `search_console_syncs` (never with secrets) and stops the run; the page shows the last failure until a newer day succeeds.
- Tables (additive): `search_console_rows` (day × page × query; page = decoded URL path), `search_console_syncs`.
- A «page» is the path only (decoded, no query/hash/trailing slash) so a Search Console URL and an attribution `landingPath` compare equal.
- Google hides very rare queries; the numbers are what Google returns. Reports are bounded (1 000 pages, 20 000 query/page pairs).

## Settings (domain *markets*)

`seo.gscEnabled` (1) · `seo.minImpressions` (50) · `seo.poorPosition` (10) · `seo.lowCtrPct` (2).

## API (ADMIN only)

`GET /admin/seo/search-console/status` · `/pages?from&to` · `/gaps?from&to` · `POST /admin/seo/search-console/sync { days }` (1–90).
