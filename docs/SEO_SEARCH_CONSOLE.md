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

## Sign in with your own Google account (OAuth) — when Google refuses the service account

Since April 2026 Search Console and GA4 often refuse a newly created service account in
«Users and permissions» («email not found», a Google bug). The backend can sign in with the
owner's Google account instead; when the three OAuth values are set they win over the service account.
One sign-in serves both Search Console and Google Analytics 4.

1. Google Cloud → APIs & Services → **Library**: enable **Google Search Console API** and
   **Google Analytics Data API**.
2. **OAuth consent screen**: User type *External*, app name «Montra reports», your email. Then
   **Publish app** (status *In production*): in *Testing* the refresh token expires after 7 days.
   Google shows «unverified app» once when you sign in; that is expected for your own use.
3. **Credentials → Create credentials → OAuth client ID** → *Web application*; Authorized redirect
   URI: `https://developers.google.com/oauthplayground`.
4. Open `https://developers.google.com/oauthplayground` → ⚙ → *Use your own OAuth credentials* →
   paste the client ID and secret. In «Input your own scopes» paste
   `https://www.googleapis.com/auth/webmasters.readonly https://www.googleapis.com/auth/analytics.readonly`
   → *Authorize APIs* → sign in with the Google account that owns the Search Console property and
   the GA4 property → *Exchange authorization code for tokens* → copy the **Refresh token**.
5. GitHub → Settings → Secrets and variables → Actions:
   - Variable `GOOGLE_OAUTH_CLIENT_ID`
   - Secret `GOOGLE_OAUTH_CLIENT_SECRET`
   - Secret `GOOGLE_OAUTH_REFRESH_TOKEN`
   - Variable `GA4_PROPERTY_ID`: GA4 → Admin → Property settings → **Property ID** (numbers only, not the `G-…` measurement ID)
   - keep Variable `GSC_SITE_URL` (`sc-domain:montralift.com`)
6. Deploy (any merge to master, or re-run «Build and Deploy»), then admin → «بحث جوجل (SEO)»:
   the banner says «بحسابك على جوجل», press «اسحب آخر 30 يوم»; the GA4 block fills by itself.

A refused refresh token (revoked, password changed, app left in *Testing*) shows «mint a new one»:
repeat step 4 and replace the secret.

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

## IndexNow (Bing, Copilot, Yandex)

Google finds changes through the sitemap. Bing and the engines that read its index can be told: every day at **04:40 Cairo time**
the backend reads the site's own `sitemap.xml`, takes the pages whose `lastmod` is from the last day, and sends them to
`api.indexnow.org` (`backend/src/growth/indexnow.service.ts`; production only, nothing to set up).

- There is no account and no secret. The protocol asks for a text file on the site whose name is the key:
  `frontend-client/public/<key>.txt`. It is public by design. To change it, change the file and `INDEXNOW_KEY` together (a test holds them equal).
- So `lastmod` has to be true: it is the product's, the shelf's or the choice's last real change, not the day of the build.
- Engines being away is logged as a warning, and the next day tries again.

## Titles that follow the live figures

- **Prices of a lift** (`/elevator-price-calculator`, `/elevator-price/*`): the title and description carry the least and the usual
  price from the owner's price list (docs/LIFT_PRICES.md), the same table the page prints (`frontend-client/lib/calculator/headline.ts`).
  Nothing is typed; with nothing priced, or a list nobody has reviewed for 60 days, the written title in `content/calculator` stands.
  The table's floors and cabin sizes lead to their own pages (`floorsPath`, `personsPath`): add a page and its row links to it.
- **The year:** a maker's title in the admin and a price article's title were typed with their year. `lib/seo/this-year.ts` moves a
  passed year to the current one when the page is shown, so write the year once and leave it.
- **Words people use:** where most ask in other words than the shelf's own, `asked` in `content/categories/choices.ts` heads and
  titles the page with theirs («ماكينات مصاعد تركي»). `/prices` links each group's pages by origin, maker and size.

## What is kept out of the index

- `/market?from=…` and `/market?title=…` (the request form filled in, one address for each product) answer
  `X-Robots-Tag: noindex, follow` (`next.config.ts`). They must stay crawlable in `robots.ts`, or Google never reads that.
  Links to a filled form carry `rel="nofollow"`. Once Search Console → الفهرسة → الصفحات shows none of them as indexed,
  `Disallow: /market?` in `robots.ts` saves the crawl as well.
- Addresses of the earlier site on this domain (`/ar`, `/en`, `/ar/terms`, `/en/product`…) redirect for good to today's pages.

The sitemap also names each page's own picture (a product's photo at its `/trimmed/…` address, a shelf's and a guide's 3D
picture), for the picture results: the API host's own copies carry `noindex`.
