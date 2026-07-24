# Technical SEO Foundation — Design Spec

**Date:** 2026-07-24
**Scope:** `frontend-client` (Montra Marketplace, Next.js 16 App Router)
**Goal:** Make the highest-value commercial pages indexable and rich-result-eligible for the Egyptian elevator market, Arabic-first.

---

## Reality note

This spec is the *technical foundation* for ranking — not a guarantee of a ranking position. Ranking #1 in Egypt is earned over weeks/months and also depends on backlinks, content depth, and competitors. What we control here: making sure Google can crawl, understand, and richly display our pages. That is the prerequisite for everything else.

## Current state (audit summary)

- Content pages (blog, guides) are already server-rendered with JSON-LD. **Good.**
- **Home** (`app/page.tsx`) is already a server component fetching via `lib/api/server.ts` → `fetchFromApi`. Missing: metadata richness + site-wide Organization/WebSite JSON-LD.
- **Product detail** (`app/items/[id]/page.tsx`) and **categories** (`app/categories/page.tsx`) are full `"use client"` — Google crawls empty HTML. No metadata, no JSON-LD.
- No `metadataBase`; domain `https://montralift.com` hardcoded in 8 places.
- Sitemap omits products and categories.
- i18n is cookie-based (default `ar`), no per-locale URLs → hreflang is out of scope (Phase 2).

## Key facts the design relies on

- Server fetch helper: `fetchFromApi<T>(path, init?, {revalidate})` in `lib/api/server.ts`. Uses `API_URL`/`NEXT_PUBLIC_API_URL`, default `revalidate: 60`, throws on non-OK.
- Endpoints (public, no auth needed for reads): `GET /client/items/{id}`, `GET /client/items?params`, `GET /categories`, `GET /categories/{id}`.
- `Item` fields available: `id, name, nameAr, description, descriptionAr, category{id,name,nameAr}, brand, specifications, images[], finalPrice, stockAvailability{totalStock,lowestLeadTime,isAvailable}`. No `slug` on items (only id) → Arabic product slugs are Phase 2 (needs backend field).
- `Category` has a `slug` field, but there is **no** `/categories/[slug]` route today — category browsing is `/items?category={id}` (query params). Per-category landing routes = Phase 2.
- `isUnpriced(item)` helper distinguishes items no supplier lists (no price, not orderable).
- Googlebot sends no `preferred-locale` cookie → `generateMetadata` defaults to Arabic. This is exactly what we want (Arabic-first canonical).

## Scope (approved)

**In:** Foundation + server-shell refactor of **product detail, categories, home**, plus expanded sitemap.
**Out (Phase 2, flagged only):** hreflang/per-locale URLs, Arabic product slugs, `/categories/[slug]` routes, re-enabling `images.unoptimized`.

---

## Architecture

### 1. Centralized site config — `lib/seo/site.ts`
Single source of truth, env-overridable:
```ts
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://montralift.com").replace(/\/$/, "");
export const SITE_NAME_AR = "مونترا ماركت بليس";
export const SITE_NAME_EN = "Montra Marketplace";
export const ORG_NAME_AR = "مونترا";
export const DEFAULT_OG_IMAGE = `${SITE_URL}/og-default.png`; // existing or added asset
```
New code and the root layout use this. (The 8 hardcoded literals in sitemap/robots/blog/guides are left working; optionally repointed if low-risk.)

### 2. JSON-LD helper — `components/seo/JsonLd.tsx`
Tiny server component mirroring the guides pattern:
```tsx
export function JsonLd({ data }: { data: object }) {
  return <script type="application/ld+json"
    dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }} />;
}
```

### 3. Site-wide structured data — `components/seo/SiteJsonLd.tsx`
Renders `Organization` + `WebSite` (with `SearchAction` → `/items?search={query}`), Arabic-first. Mounted once in `app/layout.tsx` `<body>`. This is server-rendered globally.

### 4. Root layout metadata (`app/layout.tsx`)
Extend `generateMetadata` to add:
- `metadataBase: new URL(SITE_URL)`
- default `openGraph` (siteName, locale `ar_EG` / `en_US`, type `website`, default image)
- default `twitter` (`summary_large_image`)
- `alternates.canonical` left per-page (root stays generic)
Add `<SiteJsonLd />` in body.

### 5. Product detail server shell
- **`components/product/ItemDetailClient.tsx`** (`"use client"`): the current 638-line page body, changed only to accept `initialItem: Item` and seed `useState(initialItem)` / start with `loading=false`. Keeps its own related-items fetch and all interactivity. Minimal edits to the body.
- **`app/items/[id]/page.tsx`** (server component, replaces current file):
  - `generateMetadata({params})`: `fetchItem(id)`; if null → `{ title: "المنتج غير موجود", robots: { index:false } }`. Else Arabic-first `title = "{nameAr} | {categoryAr} | مونترا"`, `description` from `descriptionAr` (truncated ~155 chars, fallback templated), `alternates.canonical = /items/{id}`, `openGraph` with product image.
  - Component: `fetchItem(id)`; if null → `notFound()`. Render `<ProductJsonLd item={item}/>`, `<BreadcrumbJsonLd/>`, then `<ItemDetailClient initialItem={item}/>`.
  - Next dedupes the two identical `fetch`es (metadata + body) within one request, so it's one network call.
- **`components/product/ProductJsonLd.tsx`**: `@type: Product` — `name` (Arabic), `image`, `description`, `brand`, `sku: id`, `category`, `url`. `offers` **only when priced** (`!isUnpriced`): `priceCurrency: "EGP"`, `price: finalPrice`, `availability: InStock/OutOfStock`, `seller: Organization`. Unpriced → Product without offers (still valid). Plus a `BreadcrumbList` (home → items → category → product), Arabic labels.

### 6. Categories server shell
- **`components/category/CategoriesClient.tsx`** (`"use client"`): current categories page body, accepts `initialCategories: Category[]`, seeds state, `loading=false`.
- **`app/categories/page.tsx`** (server): `export const metadata` (Arabic title/description/canonical). `fetchCategories()`; render `CollectionPage` + `ItemList` JSON-LD (each category as `ListItem` linking `/items?category={id}`) and `<CategoriesClient initialCategories={cats}/>`.

### 7. Home
- Add `export const metadata` / extend for canonical `/` + Arabic keyword-rich title/description/OG. (Content already SSR'd via `HomeContent`.) Site-wide Organization/WebSite comes from `<SiteJsonLd/>` in layout, so no per-page org needed.

### 8. Server catalog module — `lib/catalog/server.ts` (`"server-only"`)
Typed wrappers over `fetchFromApi`, returning `null`/`[]` on failure (never throw into render):
- `fetchItem(id): Promise<Item | null>`
- `fetchCategories(): Promise<Category[]>`
- `fetchAllItemIds(): Promise<{id:string; updatedAt?:string}[]>` (for sitemap; `/client/items?limit=2000`)
Used by pages **and** sitemap.

### 9. Sitemap (`app/sitemap.ts`)
Add: `/categories`, and one entry per product `/items/{id}` (priority 0.6, weekly). Keep existing static/guides/blog.

## Data flow (product detail)
```
Googlebot GET /items/{id}
  → generateMetadata: fetchItem(id) ──┐ (deduped)
  → page: fetchItem(id) ──────────────┘ one fetch → API /client/items/{id}
  → SSR HTML: <title> + <meta> + Product JSON-LD + Breadcrumb JSON-LD + rendered product markup
  → ItemDetailClient hydrates (seeded, no loading flash), fetches related client-side
```

## Error handling
- `fetchItem` null → product page `notFound()` (proper 404, `robots noindex` via metadata).
- `fetchCategories` [] → categories page renders empty state (client component already handles).
- Sitemap fetch failure → fall back to static/guides/blog only (never 500 the sitemap).
- All server fetches wrapped; a failing API never blanks a page or throws in render.

## Testing / verification
1. `npm run build` in `frontend-client` succeeds (TS + Next build).
2. `npm run lint` clean on changed files.
3. Run prod build locally; `curl` product + categories + home and assert SSR HTML contains: correct `<title>`, `<meta name="description">`, and `application/ld+json` with `"@type":"Product"` / `"CollectionPage"` / `"Organization"`.
4. Paste rendered JSON-LD into Google Rich Results validator (manual, noted to user).
5. Confirm `/sitemap.xml` includes product + category URLs.
6. Confirm no hydration warnings introduced (client shells seed from server props).

## Risks
- **Product detail is a large client file.** Mitigation: move body verbatim into client component, add only `initialItem` seeding — no logic rewrite.
- **Auth on `/client/items/{id}`.** Home already fetches `/client/items` server-side unauthenticated, so reads are public. Verified by existing working home SSR.
- **Double fetch.** Mitigated by Next fetch dedup (same URL+options in one request).

## Phase 2 backlog (not this session)
- Per-locale URL routing (`/ar`, `/en`) + hreflang alternates.
- Arabic product slugs (`/items/{slug}-{id}`) — needs backend slug field.
- Dedicated `/categories/[slug]` landing pages (replace query-param browsing) — big keyword win.
- Re-enable `next/image` optimization (`unoptimized: false`) for Core Web Vitals.
- FAQ schema on category/product, review/rating schema once reviews ship.
