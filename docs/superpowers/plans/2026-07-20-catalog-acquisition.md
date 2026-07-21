# Catalog Acquisition Pipeline — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Scrape the full `egylifts.com` elevator spare-parts catalog, clean and enrich it into bilingual SEO-ready records, download and risk-tag its media, and emit an Excel workbook plus media directory that a guarded seeder loads into the Montra database.

**Architecture:** Seven file-to-file pipeline stages under `scripts/catalog-import/`, each reading the previous stage's output and writing its own, so any stage is independently re-runnable. Pure parsing/grouping functions are unit-tested against committed HTML fixtures; network and AI calls live behind thin adapters so they never run in tests. A separate `backend/prisma/seed-catalog.ts` consumes the workbook.

**Tech Stack:** TypeScript run via `npx tsx` (matching `scripts/generate-chatbot-kb.ts`), `cheerio` for HTML parsing, `sharp` for WebP conversion, `xlsx` (SheetJS, already a backend dependency) for the workbook, a deterministic template generator (default, key-free) with `@google/genai` (Gemini 2.5 Flash) wired behind the same interface for enrichment, Node 22's built-in `node --test` runner and `fetch`.

**Spec:** `docs/superpowers/specs/2026-07-20-catalog-acquisition-design.md`

## Global Constraints

- **Node 22** (v22.22.0 confirmed). Built-in `fetch`, `node:test`, `node --import tsx`.
- Root `package.json` has **no** `"type": "module"` — keep it that way; `tsx` transpiles `.ts` to CJS and extensionless relative imports resolve correctly.
- **All pipeline code lives in `scripts/catalog-import/`.** The only file outside it is `backend/prisma/seed-catalog.ts`.
- **No Prisma schema changes in this project.** `Item` stays exactly as it is at `backend/prisma/schema.prisma:978`. SEO columns live in the workbook only.
- **Never write to `SupplierListing`.** Scraped prices are reference data only.
- Crawl politeness: **max 1 request/second, single concurrent connection** to `egylifts.com`, `User-Agent: MontraCatalogBot/1.0 (+https://montralift.com)`. Re-check `robots.txt` at the start of every crawl stage and abort if a `Disallow: /` appears.
- Every image path written to the workbook is **relative to `catalog-data/`** (e.g. `media/products/guide-rail-9mm/01.webp`).
- `catalog-data/raw/` and `node_modules` are gitignored. `catalog-data/excel/` and `catalog-data/media/` are committed deliverables.
- Test command shape: `node --import tsx --test scripts/catalog-import/__tests__/<file>.test.ts`

## Source facts (verified against live fixtures)

Confirmed selectors — do not re-derive these:

| Data | Source | Selector |
| --- | --- | --- |
| Product URL + Arabic name | category listing | `.product-thumb .caption .name a` |
| Model / SKU | category listing | `.product-thumb .caption .stats .stat-2 span:last-child` |
| Short description | category listing | `.product-thumb .caption .description` |
| Price | category listing | `.product-thumb .caption .price .price-normal` |
| Image URL | category listing | `.product-thumb .image img[data-src]` |
| Category Arabic name | category page | `#content h1 span` |
| Brand / manufacturer | product page | `li.product-manufacturer a` |
| Stock | product page | `li.product-stock span` |
| Model | product page | `li.product-model span` |
| Price | product page | `.product-price-group .product-price` |
| Primary image | `sitemap.xml` | `<url><loc>` → `<image:image><image:loc>` |

Counts: ~5,995 products, 46 category nodes (7 roots, 3 levels), 863 distinct images.

**Two facts that shape the design:**
- Product page descriptions are **empty or near-empty**, and every product shares one identical boilerplate `<meta name="description">`. Stage 4 therefore *authors* copy from name + model + brand + category; it is not a rewrite step.
- Listing product URLs carry a `?limit=100` query suffix that **must be stripped** before use as an identity key.

---

## File Structure

| File | Responsibility |
| --- | --- |
| `scripts/catalog-import/config.ts` | Paths, rate limits, constants |
| `scripts/catalog-import/types.ts` | Shared record types for every stage |
| `scripts/catalog-import/jsonl.ts` | JSONL read/write/append helpers |
| `scripts/catalog-import/slug.ts` | URL normalisation + slug generation |
| `scripts/catalog-import/http.ts` | Rate-limited, retrying, disk-cached fetch |
| `scripts/catalog-import/stage0-discover.ts` | Sitemap + category tree + listing crawl |
| `scripts/catalog-import/parse-listing.ts` | Pure: category HTML → listing records |
| `scripts/catalog-import/stage1-fetch.ts` | Resumable product-page crawl |
| `scripts/catalog-import/parse-product.ts` | Pure: product HTML → raw product |
| `scripts/catalog-import/stage2-parse.ts` | Drives `parse-product` over the cache |
| `scripts/catalog-import/stage3-group.ts` | Variant → family clustering |
| `scripts/catalog-import/enrich-provider.ts` | `EnrichmentProvider` interface + Gemini impl |
| `scripts/catalog-import/stage4-enrich.ts` | Family copy generation + variant specialisation |
| `scripts/catalog-import/stage5-media.ts` | Download, hash-dedupe, WebP, risk-tag |
| `scripts/catalog-import/stage6-emit.ts` | Build the workbook |
| `scripts/catalog-import/run.ts` | CLI orchestrator |
| `scripts/catalog-import/__fixtures__/` | Committed HTML fixtures for tests |
| `scripts/catalog-import/__tests__/` | Unit tests |
| `backend/prisma/seed-catalog.ts` | Workbook → database, guarded |

---

## Task 1: Scaffolding, types, and the HTTP layer

**Files:**
- Create: `scripts/catalog-import/config.ts`, `types.ts`, `jsonl.ts`, `slug.ts`, `http.ts`
- Create: `scripts/catalog-import/__tests__/slug.test.ts`, `__tests__/jsonl.test.ts`
- Modify: `package.json` (root), `.gitignore`

**Interfaces:**
- Produces: `PATHS`, `CRAWL`, all record types in `types.ts`, `readJsonl<T>`, `writeJsonl<T>`, `appendJsonl<T>`, `normalizeProductUrl`, `slugFromProductUrl`, `slugify`, `fetchText`, `fetchBinary`

- [ ] **Step 1: Install dependencies**

```bash
npm i cheerio@^1.0.0 sharp@^0.33.5 xlsx@^0.18.5 @google/genai@^2.12.0 dotenv@^16.4.5
npm i -D tsx@^4.19.2 @types/node@^22.10.0
```

- [ ] **Step 2: Add scripts and gitignore entries**

Add to root `package.json` `"scripts"`:

```json
"catalog:discover": "npx tsx scripts/catalog-import/run.ts discover",
"catalog:fetch": "npx tsx scripts/catalog-import/run.ts fetch",
"catalog:parse": "npx tsx scripts/catalog-import/run.ts parse",
"catalog:group": "npx tsx scripts/catalog-import/run.ts group",
"catalog:enrich": "npx tsx scripts/catalog-import/run.ts enrich",
"catalog:media": "npx tsx scripts/catalog-import/run.ts media",
"catalog:emit": "npx tsx scripts/catalog-import/run.ts emit",
"catalog:test": "node --import tsx --test scripts/catalog-import/__tests__/*.test.ts"
```

Append to `.gitignore`:

```
catalog-data/raw/
```

- [ ] **Step 3: Write `config.ts`**

```ts
import { resolve } from 'node:path'

const ROOT = resolve(__dirname, '../..')
const DATA = resolve(ROOT, 'catalog-data')

export const PATHS = {
  root: ROOT,
  data: DATA,
  raw: resolve(DATA, 'raw'),
  pages: resolve(DATA, 'raw/pages'),
  media: resolve(DATA, 'media'),
  mediaProducts: resolve(DATA, 'media/products'),
  mediaExternal: resolve(DATA, 'media/external'),
  excel: resolve(DATA, 'excel'),
  categoryTree: resolve(DATA, 'raw/category-tree.json'),
  listings: resolve(DATA, 'raw/listings.jsonl'),
  sitemapImages: resolve(DATA, 'raw/sitemap-images.json'),
  productsRaw: resolve(DATA, 'raw/products.raw.jsonl'),
  families: resolve(DATA, 'raw/families.jsonl'),
  enriched: resolve(DATA, 'raw/products.enriched.jsonl'),
  images: resolve(DATA, 'raw/images.jsonl'),
  failures: resolve(DATA, 'raw/failures.jsonl'),
  workbook: resolve(DATA, 'excel/montra-catalog.xlsx'),
} as const

export const CRAWL = {
  origin: 'https://egylifts.com',
  userAgent: 'MontraCatalogBot/1.0 (+https://montralift.com)',
  minIntervalMs: 1000,
  maxRetries: 3,
  timeoutMs: 30_000,
} as const

export const GEMINI_MODEL = 'gemini-2.5-flash'
```

- [ ] **Step 4: Write `types.ts`**

```ts
export interface CategoryNode {
  path: string          // OpenCart path, e.g. "231_232"
  id: string            // last segment, e.g. "232"
  parentPath: string | null
  level: number         // 1-based
  nameAr: string
  slug: string
  order: number
}

export interface ListingRecord {
  sourceUrl: string     // normalised, no query string
  sourceProductId: string | null
  nameAr: string
  modelAr: string | null
  shortDescAr: string | null
  priceEGP: number | null
  listImageUrl: string | null
  categoryPath: string
}

export interface RawProduct {
  sourceUrl: string
  sourceProductId: string | null
  slug: string
  nameAr: string
  modelAr: string | null
  descAr: string | null
  brandAr: string | null
  stock: number | null
  priceEGP: number | null
  imageUrls: string[]
  categoryPath: string
}

export interface Family {
  familySlug: string
  baseNameAr: string
  brandAr: string | null
  categoryPath: string
  variantAxis: string | null   // e.g. "gauge", "size", "capacity"
  memberSlugs: string[]
}

export interface FamilyCopy {
  nameEn: string
  descriptionAr: string
  descriptionEn: string
  keywords: string[]
  specKeys: string[]
}

export interface EnrichedProduct extends RawProduct {
  familySlug: string
  nameEn: string
  descriptionAr: string
  descriptionEn: string
  metaTitle: string
  metaTitleAr: string
  metaDescription: string
  metaDescriptionAr: string
  keywords: string[]
  specifications: Record<string, string>
  images: string[]      // paths relative to catalog-data/
}

export type OriginType = 'competitor' | 'manufacturer' | 'marketplace' | 'unknown'
export type ReuseRisk = 'low' | 'medium' | 'high'

export interface ImageRecord {
  path: string          // relative to catalog-data/
  sha256: string
  sourceUrl: string
  originType: OriginType
  reuseRisk: ReuseRisk
  width: number
  height: number
  usedByFamilies: string[]
}

export interface Failure {
  stage: string
  url: string
  reason: string
  at: string
}
```

- [ ] **Step 5: Write `jsonl.ts`**

```ts
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

const ensureDir = (file: string): void => {
  mkdirSync(dirname(file), { recursive: true })
}

export const readJsonl = <T>(file: string): T[] => {
  if (!existsSync(file)) return []
  return readFileSync(file, 'utf8')
    .split('\n')
    .filter((line) => line.trim().length > 0)
    .map((line) => JSON.parse(line) as T)
}

export const writeJsonl = <T>(file: string, rows: T[]): void => {
  ensureDir(file)
  writeFileSync(file, rows.map((r) => JSON.stringify(r)).join('\n') + (rows.length ? '\n' : ''), 'utf8')
}

export const appendJsonl = <T>(file: string, row: T): void => {
  ensureDir(file)
  appendFileSync(file, JSON.stringify(row) + '\n', 'utf8')
}
```

- [ ] **Step 6: Write the failing test for `slug.ts`**

Create `scripts/catalog-import/__tests__/slug.test.ts`:

```ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { normalizeProductUrl, slugFromProductUrl, slugify } from '../slug'

test('normalizeProductUrl strips the limit query suffix', () => {
  assert.equal(
    normalizeProductUrl('https://egylifts.com/-12-800-?limit=100'),
    'https://egylifts.com/-12-800-',
  )
})

test('normalizeProductUrl leaves id-style urls intact but drops limit', () => {
  assert.equal(
    normalizeProductUrl('https://egylifts.com/index.php?route=product/product&product_id=5689&limit=100'),
    'https://egylifts.com/index.php?route=product/product&product_id=5689',
  )
})

test('slugFromProductUrl uses the path segment and strips the -ar suffix', () => {
  assert.equal(slugFromProductUrl('https://egylifts.com/1-elec-wire-set-05-mm-ar'), '1-elec-wire-set-05-mm')
})

test('slugFromProductUrl falls back to product id for id-style urls', () => {
  assert.equal(
    slugFromProductUrl('https://egylifts.com/index.php?route=product/product&product_id=5689'),
    'product-5689',
  )
})

test('slugFromProductUrl produces a stable slug for a punctuation-only path', () => {
  assert.equal(slugFromProductUrl('https://egylifts.com/-12-800-'), '12-800')
})

test('slugify lowercases, strips diacritics and collapses separators', () => {
  assert.equal(slugify('Fuji  Contactor 25A!!'), 'fuji-contactor-25a')
})
```

- [ ] **Step 7: Run the test to verify it fails**

Run: `node --import tsx --test scripts/catalog-import/__tests__/slug.test.ts`
Expected: FAIL — `Cannot find module '../slug'`

- [ ] **Step 8: Write `slug.ts`**

```ts
export const normalizeProductUrl = (url: string): string => {
  const u = new URL(url)
  u.searchParams.delete('limit')
  u.searchParams.delete('sort')
  u.searchParams.delete('order')
  u.searchParams.delete('page')
  u.hash = ''
  const qs = u.searchParams.toString()
  return `${u.origin}${u.pathname}${qs ? `?${decodeURIComponent(qs)}` : ''}`
}

export const slugify = (input: string): string =>
  input
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

export const slugFromProductUrl = (url: string): string => {
  const normalized = normalizeProductUrl(url)
  const u = new URL(normalized)
  const productId = u.searchParams.get('product_id')
  if (productId) return `product-${productId}`
  const segment = decodeURIComponent(u.pathname).replace(/^\/+|\/+$/g, '')
  const cleaned = slugify(segment).replace(/-ar$/, '')
  return cleaned.length > 0 ? cleaned : `product-${Buffer.from(segment).toString('hex').slice(0, 12)}`
}
```

- [ ] **Step 9: Write the `jsonl.ts` test**

Create `scripts/catalog-import/__tests__/jsonl.test.ts`:

```ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { appendJsonl, readJsonl, writeJsonl } from '../jsonl'

test('writeJsonl then readJsonl round-trips rows', () => {
  const dir = mkdtempSync(join(tmpdir(), 'jsonl-'))
  const file = join(dir, 'nested', 'rows.jsonl')
  writeJsonl(file, [{ a: 1 }, { a: 2 }])
  assert.deepEqual(readJsonl<{ a: number }>(file), [{ a: 1 }, { a: 2 }])
  appendJsonl(file, { a: 3 })
  assert.deepEqual(readJsonl<{ a: number }>(file), [{ a: 1 }, { a: 2 }, { a: 3 }])
  rmSync(dir, { recursive: true, force: true })
})

test('readJsonl returns an empty array for a missing file', () => {
  assert.deepEqual(readJsonl('/nonexistent/path/rows.jsonl'), [])
})
```

- [ ] **Step 10: Run both tests to verify they pass**

Run: `npm run catalog:test`
Expected: PASS, 8 tests

- [ ] **Step 11: Write `http.ts`**

Network code is not unit-tested; it is exercised in Task 2 against the live site.

```ts
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { CRAWL, PATHS } from './config'

let lastRequestAt = 0
let throttleQueue: Promise<void> = Promise.resolve()

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

/**
 * Serialised via a promise chain: concurrent callers queue instead of all
 * reading the same stale `lastRequestAt` and then firing at once. This is what
 * enforces "1 req/sec, single connection" structurally rather than by caller
 * discipline.
 */
const throttle = (): Promise<void> => {
  const next = throttleQueue.then(async () => {
    const wait = CRAWL.minIntervalMs - (Date.now() - lastRequestAt)
    if (wait > 0) await sleep(wait)
    lastRequestAt = Date.now()
  })
  throttleQueue = next.catch(() => undefined)
  return next
}

const request = async (url: string): Promise<Response> => {
  let lastError: unknown
  for (let attempt = 1; attempt <= CRAWL.maxRetries; attempt++) {
    await throttle()
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': CRAWL.userAgent, 'Accept-Language': 'ar,en;q=0.8' },
        signal: AbortSignal.timeout(CRAWL.timeoutMs),
        redirect: 'follow',
      })
      if (res.status >= 500 || res.status === 429) throw new Error(`HTTP ${res.status}`)
      return res
    } catch (err) {
      lastError = err
      await sleep(1000 * 2 ** attempt)
    }
  }
  throw new Error(`fetch failed after ${CRAWL.maxRetries} attempts: ${url} — ${String(lastError)}`)
}

export const cachePathFor = (url: string): string =>
  resolve(PATHS.pages, `${createHash('sha1').update(url).digest('hex')}.html`)

/** Fetches text, caching to disk so re-runs never re-request. */
export const fetchText = async (url: string, useCache = true): Promise<string> => {
  const cached = cachePathFor(url)
  if (useCache && existsSync(cached)) return readFileSync(cached, 'utf8')
  const res = await request(url)
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`)
  const body = await res.text()
  mkdirSync(PATHS.pages, { recursive: true })
  writeFileSync(cached, body, 'utf8')
  return body
}

export const fetchBinary = async (url: string): Promise<Buffer> => {
  const res = await request(url)
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`)
  return Buffer.from(await res.arrayBuffer())
}

/** Aborts the crawl if the site starts disallowing everything. */
export const assertCrawlAllowed = async (): Promise<void> => {
  const res = await fetch(`${CRAWL.origin}/robots.txt`, {
    headers: { 'User-Agent': CRAWL.userAgent },
    signal: AbortSignal.timeout(CRAWL.timeoutMs),
  })
  if (!res.ok) return
  const directives = (await res.text())
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#'))
  if (directives.some((l) => /^disallow:\s*\/\s*$/i.test(l))) {
    throw new Error('robots.txt now disallows crawling — aborting')
  }
}
```

- [ ] **Step 12: Commit**

```bash
git add package.json package-lock.json .gitignore scripts/catalog-import
git commit -m "feat(catalog): pipeline scaffolding, shared types, and http layer"
```

---

## Task 2: Stage 0 — discover the category tree and product listings

**Files:**
- Create: `scripts/catalog-import/parse-listing.ts`, `stage0-discover.ts`
- Create: `scripts/catalog-import/__fixtures__/category.html`, `__fixtures__/sitemap-sample.xml`
- Create: `scripts/catalog-import/__tests__/parse-listing.test.ts`

**Interfaces:**
- Consumes: `fetchText`, `assertCrawlAllowed`, `normalizeProductUrl`, `slugify`, `writeJsonl` (Task 1)
- Produces: `parseCategoryPage(html, categoryPath): { nameAr, products: ListingRecord[] }`, `parseSitemapImages(xml): Record<string, string>`, `parseCategoryTree(html): CategoryNode[]`, `runDiscover(): Promise<void>`

- [ ] **Step 1: Download the test fixtures**

```bash
mkdir -p scripts/catalog-import/__fixtures__
curl -sL -A "MontraCatalogBot/1.0" \
  "https://egylifts.com/index.php?route=product/category&path=231_232&limit=100" \
  -o scripts/catalog-import/__fixtures__/category.html
curl -sL -A "MontraCatalogBot/1.0" https://egylifts.com/sitemap.xml \
  | head -c 200000 > scripts/catalog-import/__fixtures__/sitemap-sample.xml
```

- [ ] **Step 2: Write the failing test**

Create `scripts/catalog-import/__tests__/parse-listing.test.ts`:

```ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseCategoryPage, parseSitemapImages } from '../parse-listing'

const html = readFileSync(resolve(__dirname, '../__fixtures__/category.html'), 'utf8')

test('parseCategoryPage reads the Arabic category name', () => {
  assert.equal(parseCategoryPage(html, '231_232').nameAr, 'ماكينات متغيرة السرعات')
})

test('parseCategoryPage extracts every product tile', () => {
  const { products } = parseCategoryPage(html, '231_232')
  assert.equal(products.length, 50)
})

test('parseCategoryPage extracts fields and strips the limit suffix from urls', () => {
  const { products } = parseCategoryPage(html, '231_232')
  const first = products[0]
  assert.equal(first.sourceUrl, 'https://egylifts.com/-12-800-')
  assert.equal(first.nameAr, 'ماكينة مصعد سيكور 12حصان 800 كجم سرعة واحدة إيطالي')
  assert.equal(first.modelAr, 'ماكينة سيكور 12حصان إيطالي SH140 VVVF')
  assert.equal(first.priceEGP, 153000)
  assert.equal(first.listImageUrl, 'https://egylifts.com/image/cache/catalog/product-1804-250x250.jpg')
  assert.equal(first.categoryPath, '231_232')
})

test('parseSitemapImages maps product urls to their primary image', () => {
  const xml = readFileSync(resolve(__dirname, '../__fixtures__/sitemap-sample.xml'), 'utf8')
  const map = parseSitemapImages(xml)
  assert.equal(
    map['https://egylifts.com/1-elec-wire-set-05-mm-ar'],
    'https://egylifts.com/image/cache/catalog/Products/ELEC/wires/unnamed-1000x1000.jpg',
  )
})
```

- [ ] **Step 3: Run the test to verify it fails**

Run: `node --import tsx --test scripts/catalog-import/__tests__/parse-listing.test.ts`
Expected: FAIL — `Cannot find module '../parse-listing'`

- [ ] **Step 4: Write `parse-listing.ts`**

```ts
import * as cheerio from 'cheerio'
import type { CategoryNode, ListingRecord } from './types'
import { normalizeProductUrl, slugify } from './slug'

const text = (v: string | undefined): string => (v ?? '').replace(/\s+/g, ' ').trim()

export const parsePrice = (raw: string | undefined): number | null => {
  const cleaned = text(raw).replace(/[^0-9.,]/g, '').replace(/,/g, '')
  if (!cleaned) return null
  const n = Number.parseFloat(cleaned)
  return Number.isFinite(n) ? n : null
}

const productIdFromUrl = (url: string): string | null =>
  new URL(url).searchParams.get('product_id')

export const parseCategoryPage = (
  html: string,
  categoryPath: string,
): { nameAr: string; products: ListingRecord[] } => {
  const $ = cheerio.load(html)
  const nameAr = text($('#content h1').first().text())

  const products: ListingRecord[] = []
  $('.product-thumb').each((_, el) => {
    const $el = $(el)
    const href = $el.find('.caption .name a').attr('href')
    if (!href) return
    const sourceUrl = normalizeProductUrl(href)
    const img = $el.find('.image img').attr('data-src') ?? $el.find('.image img').attr('src') ?? null
    products.push({
      sourceUrl,
      sourceProductId: productIdFromUrl(sourceUrl),
      nameAr: text($el.find('.caption .name a').text()),
      modelAr: text($el.find('.caption .stats .stat-2 span').last().text()) || null,
      shortDescAr: text($el.find('.caption .description').text()).replace(/\.\.$/, '') || null,
      priceEGP: parsePrice($el.find('.caption .price .price-normal').first().text()),
      listImageUrl: img && img.includes('transparent') ? null : img,
      categoryPath,
    })
  })

  return { nameAr, products }
}

/**
 * Every product URL in sitemap.xml, normalised. Both SEO-slug and
 * `route=product/product&product_id=N` forms are real, distinct products.
 */
export const parseSitemapProductUrls = (xml: string): string[] => {
  const urls = new Set<string>()
  for (const m of xml.matchAll(/<loc>([\s\S]*?)<\/loc>/g)) {
    const raw = m[1].replace(/&amp;/g, '&').trim()
    if (raw.includes('route=product/category')) continue
    if (raw.includes('route=') && !raw.includes('route=product/product')) continue
    // Both the homepage check and normalisation must sit inside the guard: a single
    // malformed <loc> must skip that entry, never abort the whole discovery run.
    try {
      if (new URL(raw).pathname === '/' && !raw.includes('route=')) continue
      urls.add(normalizeProductUrl(raw))
    } catch {
      /* skip malformed loc */
    }
  }
  return [...urls]
}

/** Maps normalised product URL -> primary image URL, from sitemap.xml. */
export const parseSitemapImages = (xml: string): Record<string, string> => {
  const map: Record<string, string> = {}
  const blocks = xml.match(/<url>[\s\S]*?<\/url>/g) ?? []
  for (const block of blocks) {
    const loc = block.match(/<loc>([\s\S]*?)<\/loc>/)?.[1]
    const img = block.match(/<image:loc>([\s\S]*?)<\/image:loc>/)?.[1]
    if (!loc || !img) continue
    const decoded = loc.replace(/&amp;/g, '&').trim()
    try {
      map[normalizeProductUrl(decoded)] = img.replace(/&amp;/g, '&').trim()
    } catch {
      /* skip malformed loc */
    }
  }
  return map
}

/** Builds the category tree from the OpenCart path links on any page. */
export const parseCategoryTree = (html: string): CategoryNode[] => {
  const paths = new Set<string>()
  for (const m of html.matchAll(/route=product\/category&(?:amp;)?path=([0-9_]+)/g)) {
    paths.add(m[1])
  }
  return [...paths].sort().map((path, index) => {
    const segments = path.split('_')
    return {
      path,
      id: segments[segments.length - 1],
      parentPath: segments.length > 1 ? segments.slice(0, -1).join('_') : null,
      level: segments.length,
      nameAr: '',
      slug: '',
      order: index,
    }
  })
}

export const categorySlugFor = (nameAr: string, path: string): string => {
  const base = slugify(nameAr)
  return base.length > 0 ? base : `category-${path}`
}
```

- [ ] **Step 5: Run the test to verify it passes**

Run: `node --import tsx --test scripts/catalog-import/__tests__/parse-listing.test.ts`
Expected: PASS, 4 tests

- [ ] **Step 6: Write `stage0-discover.ts`**

```ts
import { mkdirSync, writeFileSync } from 'node:fs'
import { CRAWL, PATHS } from './config'
import { assertCrawlAllowed, fetchText } from './http'
import { appendJsonl, writeJsonl } from './jsonl'
import {
  categorySlugFor, parseCategoryPage, parseCategoryTree,
  parseSitemapImages, parseSitemapProductUrls,
} from './parse-listing'
import type { CategoryNode, ListingRecord } from './types'

const categoryUrl = (path: string, page: number): string =>
  `${CRAWL.origin}/index.php?route=product/category&path=${path}&limit=100&page=${page}`

export const runDiscover = async (): Promise<void> => {
  await assertCrawlAllowed()
  mkdirSync(PATHS.raw, { recursive: true })

  // 1. Sitemap -> product image map
  const sitemap = await fetchText(`${CRAWL.origin}/sitemap.xml`)
  const imageMap = parseSitemapImages(sitemap)
  writeFileSync(PATHS.sitemapImages, JSON.stringify(imageMap, null, 2), 'utf8')
  console.log(`sitemap: ${Object.keys(imageMap).length} product images`)

  // 2. Category tree, seeded from the shop page then enriched with names
  const shopHtml = await fetchText(`${CRAWL.origin}/${encodeURIComponent('شراء المنتجات')}`)
  const tree: CategoryNode[] = parseCategoryTree(shopHtml + sitemap)
  console.log(`discovered ${tree.length} categories`)

  // 3. Crawl every category, paginating until a page yields no products.
  //    Deepest categories first, so a product listed in both a parent and its child
  //    is assigned to the most specific category rather than the generic parent.
  const seen = new Set<string>()
  const listings: ListingRecord[] = []
  const crawlOrder = [...tree].sort((a, b) => b.level - a.level || a.path.localeCompare(b.path))

  for (const node of crawlOrder) {
    let page = 1
    for (;;) {
      let html: string
      try {
        html = await fetchText(categoryUrl(node.path, page))
      } catch (err) {
        appendJsonl(PATHS.failures, {
          stage: 'discover', url: categoryUrl(node.path, page),
          reason: String(err), at: new Date().toISOString(),
        })
        break
      }
      const { nameAr, products } = parseCategoryPage(html, node.path)
      if (page === 1) {
        node.nameAr = nameAr
        node.slug = categorySlugFor(nameAr, node.path)
      }
      if (products.length === 0) break

      let added = 0
      for (const p of products) {
        // First writer wins, and crawlOrder visits the deepest category first.
        if (seen.has(p.sourceUrl)) continue
        seen.add(p.sourceUrl)
        listings.push(p)
        added++
      }
      console.log(`  ${node.path} p${page}: ${products.length} tiles, ${added} new`)
      if (products.length < 100) break
      page++
    }
  }

  // 4. Union in every product URL the sitemap knows about.
  //    Roughly two thirds of the catalogue is reachable ONLY this way: those products
  //    sit in no browsable category, but they are live pages with real prices
  //    (verified by sampling). Their category is resolved later by family inheritance
  //    in Stage 3. Skipping them would silently drop most of the catalogue.
  let orphans = 0
  for (const url of parseSitemapProductUrls(sitemap)) {
    if (seen.has(url)) continue
    seen.add(url)
    listings.push({
      sourceUrl: url,
      sourceProductId: new URL(url).searchParams.get('product_id'),
      nameAr: '',
      modelAr: null,
      shortDescAr: null,
      priceEGP: null,
      listImageUrl: imageMap[url] ?? null,
      categoryPath: '',
    })
    orphans++
  }
  console.log(`sitemap union: +${orphans} products with no browsable category`)

  writeFileSync(PATHS.categoryTree, JSON.stringify(tree, null, 2), 'utf8')
  writeJsonl(PATHS.listings, listings)
  const categorised = listings.filter((l) => l.categoryPath).length
  console.log(
    `discover complete: ${tree.length} categories, ${listings.length} unique products ` +
    `(${categorised} categorised, ${listings.length - categorised} pending inheritance)`,
  )
}
```

- [ ] **Step 7: Create `run.ts` with the discover command**

```ts
import { runDiscover } from './stage0-discover'

const COMMANDS: Record<string, () => Promise<void>> = {
  discover: runDiscover,
}

const main = async (): Promise<void> => {
  const cmd = process.argv[2]
  const fn = COMMANDS[cmd]
  if (!fn) {
    console.error(`unknown command: ${cmd}\navailable: ${Object.keys(COMMANDS).join(', ')}`)
    process.exit(1)
  }
  const started = Date.now()
  await fn()
  console.log(`${cmd} finished in ${Math.round((Date.now() - started) / 1000)}s`)
}

void main()
```

- [ ] **Step 8: Run discovery for real**

Run: `npm run catalog:discover`
Expected: prints ~46 categories and a unique-product count in the 5,000–6,000 range; writes `catalog-data/raw/category-tree.json`, `listings.jsonl`, `sitemap-images.json`.

Verify:

```bash
wc -l catalog-data/raw/listings.jsonl
python3 -c "import json;t=json.load(open('catalog-data/raw/category-tree.json'));print(len(t),'cats;',sum(1 for n in t if not n['nameAr']),'unnamed')"
```

Expected: >4,500 listings; 0 unnamed categories.

- [ ] **Step 9: Commit**

```bash
git add scripts/catalog-import package.json
git commit -m "feat(catalog): stage 0 discovery — category tree, listings, sitemap images"
```

---

## Task 3: Stage 1 + 2 — fetch product pages and parse them

**Files:**
- Create: `scripts/catalog-import/parse-product.ts`, `stage1-fetch.ts`, `stage2-parse.ts`
- Create: `scripts/catalog-import/__fixtures__/product.html`
- Create: `scripts/catalog-import/__tests__/parse-product.test.ts`
- Modify: `scripts/catalog-import/run.ts`

**Interfaces:**
- Consumes: `ListingRecord`, `fetchText`, `readJsonl`, `writeJsonl`, `slugFromProductUrl`
- Produces: `parseProductPage(html, listing, primaryImage): RawProduct`, `runFetch()`, `runParse()`

- [ ] **Step 1: Download the product fixture**

```bash
curl -sL -A "MontraCatalogBot/1.0" https://egylifts.com/1-elec-wire-set-05-mm-ar \
  -o scripts/catalog-import/__fixtures__/product.html
```

- [ ] **Step 2: Write the failing test**

Create `scripts/catalog-import/__tests__/parse-product.test.ts`:

```ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseProductPage } from '../parse-product'
import type { ListingRecord } from '../types'

const html = readFileSync(resolve(__dirname, '../__fixtures__/product.html'), 'utf8')

const listing: ListingRecord = {
  sourceUrl: 'https://egylifts.com/1-elec-wire-set-05-mm-ar',
  sourceProductId: null,
  nameAr: 'لفة سلك 0.5 مم',
  modelAr: null,
  shortDescAr: null,
  priceEGP: null,
  listImageUrl: null,
  categoryPath: '237_240',
}

test('parseProductPage extracts brand, stock, model and price', () => {
  const p = parseProductPage(html, listing, null)
  assert.equal(p.nameAr, 'لفة سلك 0.5 مم')
  assert.equal(p.brandAr, 'الجمل لمهمات المصاعد')
  assert.equal(p.stock, 9983)
  assert.equal(p.modelAr, 'لفة سلك 0.5 مم')
  assert.equal(p.priceEGP, 350)
})

test('parseProductPage derives the slug from the source url', () => {
  assert.equal(parseProductPage(html, listing, null).slug, '1-elec-wire-set-05-mm')
})

test('parseProductPage prefers the sitemap image and dedupes image urls', () => {
  const img = 'https://egylifts.com/image/cache/catalog/Products/ELEC/wires/unnamed-1000x1000.jpg'
  const p = parseProductPage(html, { ...listing, listImageUrl: img }, img)
  assert.deepEqual(p.imageUrls, [img])
})

test('parseProductPage keeps description null when the source has none', () => {
  assert.equal(parseProductPage(html, listing, null).descAr, null)
})

// Sitemap-union products carry NO listing name, so the page must supply it. Asserting
// with a populated listing.nameAr would pass even when page parsing is broken.
test('parseProductPage reads the name from the page when the listing has none', () => {
  const bare: ListingRecord = { ...listing, nameAr: '', modelAr: null, categoryPath: '' }
  const p = parseProductPage(html, bare, null)
  assert.equal(p.nameAr, 'لفة سلك 0.5 مم')
  assert.notEqual(p.nameAr, '')
})
```

- [ ] **Step 3: Run the test to verify it fails**

Run: `node --import tsx --test scripts/catalog-import/__tests__/parse-product.test.ts`
Expected: FAIL — `Cannot find module '../parse-product'`

- [ ] **Step 4: Write `parse-product.ts`**

```ts
import * as cheerio from 'cheerio'
import { parsePrice } from './parse-listing'
import { slugFromProductUrl } from './slug'
import type { ListingRecord, RawProduct } from './types'

const text = (v: string): string => v.replace(/\s+/g, ' ').trim()

/** The source ships one identical boilerplate description on every product; treat it as absent. */
const BOILERPLATE = /تقوم شركة مصاعد مصر\s+بتوريد هذ البند/

export const parseProductPage = (
  html: string,
  listing: ListingRecord,
  primaryImage: string | null,
): RawProduct => {
  const $ = cheerio.load(html)

  // Many product pages render the <h1> OUTSIDE #content, so a #content-scoped
  // selector silently yields "". That matters most for sitemap-union products, whose
  // listing carries no name at all — they would end up nameless, then collapse into
  // one giant family. Fall back to any h1, then to the listing.
  const nameAr =
    text($('#content h1').first().text()) || text($('h1').first().text()) || listing.nameAr
  const brandAr = text($('li.product-manufacturer a').first().text()) || null
  const modelAr = text($('li.product-model span').first().text()) || listing.modelAr
  const stockRaw = text($('li.product-stock span').first().text())
  const stock = /^\d+$/.test(stockRaw) ? Number.parseInt(stockRaw, 10) : null
  const priceEGP = parsePrice($('.product-price-group .product-price').first().text()) ?? listing.priceEGP

  const descHtml = $('#tab-description').text()
  const descAr = (() => {
    const t = text(descHtml)
    if (!t || t.length < 15 || BOILERPLATE.test(t)) return listing.shortDescAr
    return t
  })()

  const gallery = $('.image-additional a, a.thumbnail')
    .map((_, el) => $(el).attr('href') ?? '')
    .get()
    .filter((u) => u.includes('/catalog/'))

  const imageUrls = [...new Set(
    [primaryImage, listing.listImageUrl, ...gallery].filter((u): u is string => Boolean(u)),
  )]

  return {
    sourceUrl: listing.sourceUrl,
    sourceProductId: listing.sourceProductId,
    slug: slugFromProductUrl(listing.sourceUrl),
    nameAr,
    modelAr,
    descAr,
    brandAr,
    stock,
    priceEGP,
    imageUrls,
    categoryPath: listing.categoryPath,
  }
}
```

- [ ] **Step 5: Run the test to verify it passes**

Run: `node --import tsx --test scripts/catalog-import/__tests__/parse-product.test.ts`
Expected: PASS, 4 tests

- [ ] **Step 6: Write `stage1-fetch.ts`**

```ts
import { existsSync } from 'node:fs'
import { PATHS } from './config'
import { assertCrawlAllowed, cachePathFor, fetchText } from './http'
import { appendJsonl, readJsonl } from './jsonl'
import type { ListingRecord } from './types'

export const runFetch = async (): Promise<void> => {
  await assertCrawlAllowed()
  const listings = readJsonl<ListingRecord>(PATHS.listings)
  const pending = listings.filter((l) => !existsSync(cachePathFor(l.sourceUrl)))
  console.log(`${listings.length} products, ${pending.length} still to fetch`)

  let done = 0
  let failed = 0
  for (const listing of pending) {
    try {
      await fetchText(listing.sourceUrl)
    } catch (err) {
      failed++
      appendJsonl(PATHS.failures, {
        stage: 'fetch', url: listing.sourceUrl,
        reason: String(err), at: new Date().toISOString(),
      })
    }
    done++
    if (done % 100 === 0) {
      const pct = ((done / pending.length) * 100).toFixed(1)
      console.log(`  ${done}/${pending.length} (${pct}%), ${failed} failed`)
    }
  }
  console.log(`fetch complete: ${done} attempted, ${failed} failed`)
}
```

- [ ] **Step 7: Write `stage2-parse.ts`**

```ts
import { existsSync, readFileSync } from 'node:fs'
import { PATHS } from './config'
import { cachePathFor } from './http'
import { appendJsonl, readJsonl, writeJsonl } from './jsonl'
import { parseProductPage } from './parse-product'
import type { ListingRecord, RawProduct } from './types'

export const runParse = async (): Promise<void> => {
  const listings = readJsonl<ListingRecord>(PATHS.listings)
  const imageMap = JSON.parse(readFileSync(PATHS.sitemapImages, 'utf8')) as Record<string, string>

  const products: RawProduct[] = []
  let missing = 0
  for (const listing of listings) {
    const cached = cachePathFor(listing.sourceUrl)
    if (!existsSync(cached)) {
      missing++
      continue
    }
    try {
      products.push(
        parseProductPage(readFileSync(cached, 'utf8'), listing, imageMap[listing.sourceUrl] ?? null),
      )
    } catch (err) {
      appendJsonl(PATHS.failures, {
        stage: 'parse', url: listing.sourceUrl,
        reason: String(err), at: new Date().toISOString(),
      })
    }
  }

  writeJsonl(PATHS.productsRaw, products)
  const withBrand = products.filter((p) => p.brandAr).length
  const withImage = products.filter((p) => p.imageUrls.length > 0).length
  console.log(
    `parse complete: ${products.length} products (${missing} uncached), ` +
    `${withBrand} with brand, ${withImage} with image`,
  )
}
```

- [ ] **Step 8: Register both commands in `run.ts`**

Replace the `COMMANDS` map:

```ts
import { runDiscover } from './stage0-discover'
import { runFetch } from './stage1-fetch'
import { runParse } from './stage2-parse'

const COMMANDS: Record<string, () => Promise<void>> = {
  discover: runDiscover,
  fetch: runFetch,
  parse: runParse,
}
```

- [ ] **Step 9: Run the crawl**

Run: `npm run catalog:fetch`
Expected: progress every 100 products. **This takes ~1.5–2 hours** at 1 req/sec. It is resumable — re-running skips everything already cached.

Then: `npm run catalog:parse`
Expected: `parse complete: N products ...` with N matching the listing count.

- [ ] **Step 10: Commit**

```bash
git add scripts/catalog-import
git commit -m "feat(catalog): stage 1-2 product page crawl and parsing"
```

---

## Task 4: Stage 3 — group variants into families

**Files:**
- Create: `scripts/catalog-import/stage3-group.ts`
- Create: `scripts/catalog-import/__tests__/group.test.ts`
- Modify: `scripts/catalog-import/run.ts`

**Interfaces:**
- Consumes: `RawProduct`, `Family`, `slugify`
- Produces: `extractVariantTokens(nameAr): { base: string; tokens: string[] }`, `detectVariantAxis(names): string | null`, `groupIntoFamilies(products): Family[]`, `runGroup()`

- [ ] **Step 1: Write the failing test**

Create `scripts/catalog-import/__tests__/group.test.ts`:

```ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  detectVariantAxis, extractVariantTokens, groupIntoFamilies,
  resolveFamilyCategory, UNCATEGORIZED,
} from '../stage3-group'
import type { RawProduct } from '../types'

const product = (nameAr: string, slug: string, extra: Partial<RawProduct> = {}): RawProduct => ({
  sourceUrl: `https://egylifts.com/${slug}`,
  sourceProductId: null,
  slug,
  nameAr,
  modelAr: null,
  descAr: null,
  brandAr: 'الجمل لمهمات المصاعد',
  stock: 10,
  priceEGP: 100,
  imageUrls: [],
  categoryPath: '237_240',
  ...extra,
})

test('extractVariantTokens strips numeric measurements from the base name', () => {
  const { base, tokens } = extractVariantTokens('لفة سلك 0.5 مم')
  assert.equal(base, 'لفة سلك مم')
  assert.deepEqual(tokens, ['0.5'])
})

test('detectVariantAxis recognises a millimetre axis', () => {
  assert.equal(detectVariantAxis(['لفة سلك 0.5 مم', 'لفة سلك 0.75 مم']), 'mm')
})

test('detectVariantAxis recognises a kilogram capacity axis', () => {
  assert.equal(detectVariantAxis(['ماكينة 800 كجم', 'ماكينة 1000 كجم']), 'kg')
})

test('groupIntoFamilies clusters wire gauges into one family', () => {
  const families = groupIntoFamilies([
    product('لفة سلك 0.5 مم', 'wire-05'),
    product('لفة سلك 0.75 مم', 'wire-075'),
    product('لفة سلك 1 مم', 'wire-1'),
  ])
  assert.equal(families.length, 1)
  assert.equal(families[0].memberSlugs.length, 3)
  assert.equal(families[0].variantAxis, 'mm')
})

test('groupIntoFamilies keeps different brands in different families', () => {
  const families = groupIntoFamilies([
    product('كونتاكتور 25 أمبير', 'c-fuji', { brandAr: 'Fuji' }),
    product('كونتاكتور 25 أمبير', 'c-ls', { brandAr: 'LS' }),
  ])
  assert.equal(families.length, 2)
})

test('groupIntoFamilies gives a singleton product its own family', () => {
  const families = groupIntoFamilies([product('مفتاح حد السرعة', 'governor-switch')])
  assert.equal(families.length, 1)
  assert.deepEqual(families[0].memberSlugs, ['governor-switch'])
  assert.equal(families[0].variantAxis, null)
})

test('an uncategorised product inherits the category of its categorised sibling', () => {
  const families = groupIntoFamilies([
    product('لفة سلك 0.5 مم', 'wire-05', { categoryPath: '237_240' }),
    product('لفة سلك 0.75 مم', 'wire-075', { categoryPath: '' }),
  ])
  assert.equal(families.length, 1)
  assert.equal(families[0].categoryPath, '237_240')
})

test('resolveFamilyCategory takes the majority vote among categorised members', () => {
  const members = [
    product('a', 'a', { categoryPath: '231' }),
    product('a', 'b', { categoryPath: '237' }),
    product('a', 'c', { categoryPath: '237' }),
    product('a', 'd', { categoryPath: '' }),
  ]
  assert.equal(resolveFamilyCategory(members), '237')
})

test('a family with no categorised member falls back to UNCATEGORIZED', () => {
  const families = groupIntoFamilies([product('بند مجهول', 'unknown-part', { categoryPath: '' })])
  assert.equal(families[0].categoryPath, UNCATEGORIZED)
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --import tsx --test scripts/catalog-import/__tests__/group.test.ts`
Expected: FAIL — `Cannot find module '../stage3-group'`

- [ ] **Step 3: Write `stage3-group.ts`**

```ts
import { PATHS } from './config'
import { readJsonl, writeJsonl } from './jsonl'
import { slugify } from './slug'
import type { Family, RawProduct } from './types'

const NUMBER = /\d+(?:[.,]\d+)?/g

/** Splits a name into its non-numeric base and the numeric tokens that vary between siblings. */
export const extractVariantTokens = (nameAr: string): { base: string; tokens: string[] } => {
  const tokens = (nameAr.match(NUMBER) ?? []).map((t) => t.replace(',', '.'))
  const base = nameAr.replace(NUMBER, ' ').replace(/\s+/g, ' ').trim()
  return { base, tokens }
}

const AXES: Array<{ axis: string; re: RegExp }> = [
  { axis: 'mm', re: /\bمم\b|\bملم\b|\bmm\b/i },
  { axis: 'kg', re: /\bكجم\b|\bكيلو\b|\bkg\b/i },
  { axis: 'amp', re: /\bأمبير\b|\bامبير\b|\ba\b(?![a-z])/i },
  { axis: 'hp', re: /\bحصان\b|\bhp\b/i },
  { axis: 'volt', re: /\bفولت\b|\bv\b(?![a-z])/i },
  { axis: 'meter', re: /\bمتر\b|\bm\b(?![a-z])/i },
]

export const detectVariantAxis = (names: string[]): string | null => {
  if (names.length < 2) return null
  const joined = names.join(' ')
  for (const { axis, re } of AXES) if (re.test(joined)) return axis
  return names.some((n) => NUMBER.test(n)) ? 'variant' : null
}

export const UNCATEGORIZED = 'uncategorized'

/**
 * Most of the catalogue reaches us with no category (products in no browsable
 * category). A family's categorised members vote to supply the category for its
 * uncategorised siblings; families with no categorised member at all fall back to
 * UNCATEGORIZED rather than being dropped.
 */
export const resolveFamilyCategory = (members: RawProduct[]): string => {
  const votes = new Map<string, number>()
  for (const m of members) {
    if (!m.categoryPath) continue
    votes.set(m.categoryPath, (votes.get(m.categoryPath) ?? 0) + 1)
  }
  if (votes.size === 0) return UNCATEGORIZED
  return [...votes.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0]
}

/**
 * Families key on (brand, numeric-stripped name) — deliberately NOT on category, so an
 * uncategorised product still groups with its categorised siblings and can inherit
 * their category. Products whose names differ only by measurements collapse together;
 * everything else stays a singleton family.
 */
export const groupIntoFamilies = (products: RawProduct[]): Family[] => {
  const buckets = new Map<string, RawProduct[]>()
  for (const p of products) {
    const { base } = extractVariantTokens(p.nameAr)
    // An all-numeric name strips to an empty base; keying on that would merge unrelated
    // products (part numbers "123" and "456") into one family under one description.
    // Fall back to the raw name so they stay distinct.
    const key = `${p.brandAr ?? '-'}||${base || p.nameAr}`
    const bucket = buckets.get(key)
    if (bucket) bucket.push(p)
    else buckets.set(key, [p])
  }

  const used = new Set<string>()
  const families: Family[] = []
  for (const members of buckets.values()) {
    const { base } = extractVariantTokens(members[0].nameAr)
    let familySlug = slugify(members[0].slug.replace(NUMBER, '')) || slugify(members[0].slug)
    if (!familySlug) familySlug = `family-${families.length + 1}`
    let unique = familySlug
    let n = 2
    while (used.has(unique)) unique = `${familySlug}-${n++}`
    used.add(unique)

    families.push({
      familySlug: unique,
      baseNameAr: base || members[0].nameAr,
      brandAr: members[0].brandAr,
      categoryPath: resolveFamilyCategory(members),
      variantAxis: detectVariantAxis(members.map((m) => m.nameAr)),
      memberSlugs: members.map((m) => m.slug),
    })
  }
  return families
}

export const runGroup = async (): Promise<void> => {
  const products = readJsonl<RawProduct>(PATHS.productsRaw)
  const families = groupIntoFamilies(products)
  writeJsonl(PATHS.families, families)
  const multi = families.filter((f) => f.memberSlugs.length > 1).length
  console.log(
    `group complete: ${products.length} products -> ${families.length} families ` +
    `(${multi} multi-variant, ${families.length - multi} singletons)`,
  )
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `node --import tsx --test scripts/catalog-import/__tests__/group.test.ts`
Expected: PASS, 6 tests

- [ ] **Step 5: Register the command and run it**

Add to `run.ts` `COMMANDS`: `group: runGroup,` with `import { runGroup } from './stage3-group'`.

Run: `npm run catalog:group`
Expected: family count materially lower than product count (target 500–1,500 families). If families exceed ~2,500, inspect `families.jsonl` and report before proceeding — the clustering is too fine and Task 5's cost assumption breaks.

- [ ] **Step 6: Commit**

```bash
git add scripts/catalog-import
git commit -m "feat(catalog): stage 3 variant family grouping"
```

---

## Task 5: Stage 4 — enrichment

**Files:**
- Create: `scripts/catalog-import/glossary.ts`, `enrich-provider.ts`, `stage4-enrich.ts`
- Create: `scripts/catalog-import/__tests__/glossary.test.ts`, `__tests__/enrich.test.ts`
- Modify: `scripts/catalog-import/run.ts`

**Interfaces:**
- Consumes: `Family`, `RawProduct`, `FamilyCopy`, `EnrichedProduct`
- Produces: `translateTerm(ar)`, `translateName(nameAr)`, `EnrichmentProvider` interface, `TemplateProvider`, `GeminiProvider`, `selectProvider()`, `buildMetaTitle(nameAr, brandAr): string`, `specializeVariant(product, family, copy): EnrichedProduct`, `runEnrich()`

**Provider decision (binding):** Stage 4 has **two** providers behind one interface.

- `TemplateProvider` is the **default** — deterministic, free, needs no API key, and
  is fully re-runnable. It composes copy from the product's own facts (name, brand,
  category, variant axis) using a static Arabic→English domain glossary.
- `GeminiProvider` is wired but **only used when `GEMINI_API_KEY` is set**. It
  produces better prose; swapping to it re-runs Stage 4 alone, with no re-scrape.

`selectProvider()` picks between them. Nothing else in the pipeline changes.

**Why a glossary:** the source is Arabic-only, but `Item.name` is a non-null English
column. A template generator cannot translate, so the glossary supplies the domain
vocabulary (~150 elevator-parts terms) once, rather than per family. Unmatched Arabic
tokens fall through to the Arabic text so a name is never silently dropped.

**Honest limitation to record in the Report sheet:** template copy is formulaic. It is
real, unique-per-product, non-duplicate text — but it reads as patterned. That is the
accepted trade for zero external dependency, and the Gemini path exists to upgrade it.

- [ ] **Step 1: Write the failing test**

Pure functions only — no network in tests.

Create `scripts/catalog-import/__tests__/enrich.test.ts`:

```ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildMetaTitle, specializeVariant, truncateMeta } from '../stage4-enrich'
import { TemplateProvider } from '../enrich-provider'
import type { Family, FamilyCopy, RawProduct } from '../types'

const family: Family = {
  familySlug: 'elec-wire-set',
  baseNameAr: 'لفة سلك مم',
  brandAr: 'الجمل لمهمات المصاعد',
  categoryPath: '237_240',
  variantAxis: 'mm',
  memberSlugs: ['wire-05', 'wire-075'],
}

const copy: FamilyCopy = {
  nameEn: 'Elevator Wire Roll',
  descriptionAr: 'لفة سلك نحاسي مخصصة لتوصيلات المصاعد الكهربائية بمعايير الأمان القياسية.',
  descriptionEn: 'Copper wire roll for elevator electrical wiring, built to standard safety specs.',
  keywords: ['سلك مصاعد', 'elevator wire'],
  specKeys: ['gauge'],
}

const product: RawProduct = {
  sourceUrl: 'https://egylifts.com/1-elec-wire-set-05-mm-ar',
  sourceProductId: null,
  slug: 'wire-05',
  nameAr: 'لفة سلك 0.5 مم',
  modelAr: 'لفة سلك 0.5 مم',
  descAr: null,
  brandAr: 'الجمل لمهمات المصاعد',
  stock: 9983,
  priceEGP: 350,
  imageUrls: [],
  categoryPath: '237_240',
}

test('buildMetaTitle appends the brand and stays within 60 characters', () => {
  const title = buildMetaTitle('لفة سلك 0.5 مم', 'الجمل')
  assert.ok(title.includes('لفة سلك 0.5 مم'))
  assert.ok(title.length <= 60)
})

test('truncateMeta cuts on a word boundary without exceeding the limit', () => {
  const out = truncateMeta('one two three four five six seven eight nine ten', 20)
  assert.ok(out.length <= 20)
  assert.ok(!out.endsWith(' '))
})

test('specializeVariant injects the variant value into the Arabic description', () => {
  const e = specializeVariant(product, family, copy)
  assert.ok(e.descriptionAr.includes('0.5'))
  assert.equal(e.familySlug, 'elec-wire-set')
})

test('specializeVariant builds a unique English name per variant', () => {
  const e = specializeVariant(product, family, copy)
  assert.ok(e.nameEn.startsWith('Elevator Wire Roll'))
  assert.ok(e.nameEn.includes('0.5'))
})

test('specializeVariant records the variant axis in specifications', () => {
  const e = specializeVariant(product, family, copy)
  assert.equal(e.specifications.mm, '0.5')
  assert.equal(e.specifications.model, 'لفة سلك 0.5 مم')
})

test('specializeVariant keeps meta description within 160 characters', () => {
  const e = specializeVariant(product, family, copy)
  assert.ok(e.metaDescriptionAr.length <= 160)
  assert.ok(e.metaDescription.length <= 160)
})

test('TemplateProvider produces bilingual copy with no API key', async () => {
  const out = await new TemplateProvider().enrichFamily({
    baseNameAr: 'لفة سلك مم',
    brandAr: 'الجمل لمهمات المصاعد',
    categoryNameAr: 'أسلاك',
    variantAxis: 'mm',
    sampleNamesAr: ['لفة سلك 0.5 مم'],
  })
  assert.ok(out.nameEn.includes('Wire'))
  assert.ok(out.descriptionAr.length > 80)
  assert.ok(out.descriptionEn.length > 80)
  assert.ok(out.keywords.length >= 3)
})

test('TemplateProvider omits the brand clause when brand is unknown', async () => {
  const out = await new TemplateProvider().enrichFamily({
    baseNameAr: 'كونتاكتور',
    brandAr: null,
    categoryNameAr: 'كهرباء',
    variantAxis: null,
    sampleNamesAr: ['كونتاكتور 25 أمبير'],
  })
  assert.equal(out.nameEn, 'Contactor')
  assert.ok(!out.descriptionEn.includes('supplied by'))
  assert.deepEqual(out.specKeys, [])
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --import tsx --test scripts/catalog-import/__tests__/enrich.test.ts`
Expected: FAIL — `Cannot find module '../stage4-enrich'`

- [ ] **Step 2b: Write `glossary.ts` and its test**

The glossary is the only translation mechanism the default provider has. Seed it with
the terms below, then extend it by scanning the 40 most common Arabic tokens in
`families.jsonl` and adding any that are missing. Every entry must be a real elevator
domain term — do not invent translations for words you cannot identify.

Test first, `scripts/catalog-import/__tests__/glossary.test.ts`:

```ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { stripTrailingUnits, toEnglishName, translateName, translateTerm } from '../glossary'

test('translateTerm maps known elevator part terms', () => {
  assert.equal(translateTerm('سلك'), 'Wire')
  assert.equal(translateTerm('ماكينة'), 'Traction Machine')
  assert.equal(translateTerm('كونتاكتور'), 'Contactor')
})

test('translateTerm returns null for unknown terms', () => {
  assert.equal(translateTerm('كلمةغيرمعروفة'), null)
})

test('translateName translates a multi-word Arabic name', () => {
  assert.equal(translateName('لفة سلك'), 'Roll Wire')
})

test('translateName preserves latin tokens and numbers verbatim', () => {
  assert.equal(translateName('كونتاكتور Fuji 25'), 'Contactor Fuji 25')
})

test('translateName keeps untranslatable arabic tokens rather than dropping them', () => {
  const out = translateName('سلك كلمةغيرمعروفة')
  assert.ok(out.startsWith('Wire'))
  assert.ok(out.includes('كلمةغيرمعروفة'))
})

test('translateName romanises unknown arabic when asked, leaving no arabic script', () => {
  const out = translateName('ماكينة سيكور', { romanise: true })
  assert.ok(out.startsWith('Traction Machine'))
  assert.ok(!/[؀-ۿ]/.test(out), `expected no arabic script, got: ${out}`)
})

test('stripTrailingUnits drops dangling unit words but keeps the head noun', () => {
  assert.equal(stripTrailingUnits('Roll Wire mm'), 'Roll Wire')
  assert.equal(stripTrailingUnits('Traction Machine HP kg'), 'Traction Machine')
  assert.equal(stripTrailingUnits('mm'), 'mm')
})

test('toEnglishName produces a clean english name with no arabic and no trailing units', () => {
  const out = toEnglishName('ماكينة مصعد سيكور حصان كجم')
  assert.ok(!/[؀-ۿ]/.test(out), `expected no arabic script, got: ${out}`)
  assert.ok(!/\b(hp|kg|mm)$/i.test(out), `expected no trailing unit, got: ${out}`)
  assert.ok(out.includes('Traction Machine'))
})
```

Then `glossary.ts`:

```ts
/**
 * Arabic -> English vocabulary for elevator spare parts. The source catalogue is
 * Arabic-only but `Item.name` is a non-null English column, so this supplies the
 * domain vocabulary once instead of translating per family.
 * Unmatched tokens fall through unchanged — a name is never silently dropped.
 */
export const GLOSSARY: Record<string, string> = {
  // core components
  'سلك': 'Wire', 'أسلاك': 'Wires', 'لفة': 'Roll', 'كابل': 'Cable',
  'ماكينة': 'Traction Machine', 'ماكينات': 'Traction Machines', 'موتور': 'Motor',
  'كونتاكتور': 'Contactor', 'كونتاكتورات': 'Contactors', 'مرحل': 'Relay',
  'دليل': 'Guide Rail', 'أدلة': 'Guide Rails', 'فلنشة': 'Fishplate',
  'باب': 'Door', 'أبواب': 'Doors', 'قفل': 'Lock', 'أقفال': 'Locks',
  'كابينة': 'Cabin', 'كبينة': 'Cabin', 'حبل': 'Rope', 'حبال': 'Ropes',
  'لوحة': 'Control Panel', 'لوحات': 'Control Panels', 'كارت': 'Board',
  'زر': 'Push Button', 'أزرار': 'Push Buttons', 'مفتاح': 'Switch',
  'حساس': 'Sensor', 'حساسات': 'Sensors', 'بطارية': 'Battery',
  'انفرتر': 'Inverter', 'محول': 'Transformer', 'قاطع': 'Circuit Breaker',
  'مسامير': 'Bolts', 'مسمار': 'Bolt', 'وزن': 'Counterweight',
  'طلمبة': 'Pump', 'زيت': 'Oil', 'فرامل': 'Brake', 'فرملة': 'Brake',
  'شاسيه': 'Sling', 'عربية': 'Car Frame', 'بكرة': 'Sheave', 'بكر': 'Sheaves',
  'حاكم': 'Governor', 'مصعد': 'Elevator', 'مصاعد': 'Elevators',
  'اسانسير': 'Elevator', 'أسانسير': 'Elevator',
  'طوارئ': 'Emergency', 'إنارة': 'Lighting', 'انارة': 'Lighting',
  'شاشة': 'Display', 'عداد': 'Counter', 'جرس': 'Bell', 'انتركم': 'Intercom',
  'مروحة': 'Fan', 'سكينة': 'Isolator', 'ترابيزة': 'Bracket',
  // qualifiers
  'كهربائي': 'Electric', 'كهربائية': 'Electric', 'أوتوماتيك': 'Automatic',
  'يدوي': 'Manual', 'مزدوج': 'Double', 'مفرد': 'Single',
  'علوي': 'Upper', 'سفلي': 'Lower', 'خارجي': 'External', 'داخلي': 'Internal',
  'ثقيل': 'Heavy Duty', 'صيني': 'Chinese', 'إيطالي': 'Italian', 'ايطالي': 'Italian',
  'تركي': 'Turkish', 'مصري': 'Egyptian', 'ألماني': 'German', 'الماني': 'German',
  'كامل': 'Complete', 'طقم': 'Set', 'قطعة': 'Piece',
  // units (kept so names read naturally)
  'مم': 'mm', 'ملم': 'mm', 'سم': 'cm', 'متر': 'm',
  'كجم': 'kg', 'كيلو': 'kg', 'حصان': 'HP', 'أمبير': 'A', 'امبير': 'A',
  'فولت': 'V', 'وات': 'W', 'مقاس': 'Size',
}

const isLatinOrNumeric = (token: string): boolean => /^[A-Za-z0-9./-]+$/.test(token)

export const translateTerm = (arabic: string): string | null =>
  GLOSSARY[arabic.trim()] ?? null

const AR_TO_LATIN: Record<string, string> = {
  'ا': 'a', 'أ': 'a', 'إ': 'i', 'آ': 'a', 'ب': 'b', 'ت': 't', 'ث': 'th', 'ج': 'g',
  'ح': 'h', 'خ': 'kh', 'د': 'd', 'ذ': 'z', 'ر': 'r', 'ز': 'z', 'س': 's', 'ش': 'sh',
  'ص': 's', 'ض': 'd', 'ط': 't', 'ظ': 'z', 'ع': 'a', 'غ': 'gh', 'ف': 'f', 'ق': 'q',
  'ك': 'k', 'ل': 'l', 'م': 'm', 'ن': 'n', 'ه': 'h', 'و': 'w', 'ي': 'y', 'ى': 'a',
  'ة': 'a', 'ؤ': 'w', 'ئ': 'y', 'ء': '',
}

/**
 * Last-resort romanisation for Arabic tokens with no glossary entry, used ONLY in
 * English output. Without it, brand and category words leak untranslated into the
 * English name — `Item.name` would read "Traction Machine سيكور".
 */
export const transliterate = (arabic: string): string => {
  const out = [...arabic.trim()]
    .map((ch) => AR_TO_LATIN[ch] ?? (/[؀-ۿ]/.test(ch) ? '' : ch))
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
  return out.length > 0 ? out.charAt(0).toUpperCase() + out.slice(1) : ''
}

/** Unit words that are meaningful mid-name but noise when left dangling at the end. */
const TRAILING_UNITS = new Set(['mm', 'cm', 'm', 'kg', 'hp', 'a', 'v', 'w', 'size'])

/** Drops dangling unit words left behind when Stage 3 stripped the measurement. */
export const stripTrailingUnits = (name: string): string => {
  const tokens = name.split(/\s+/).filter((t) => t.length > 0)
  while (tokens.length > 1 && TRAILING_UNITS.has(tokens[tokens.length - 1].toLowerCase())) {
    tokens.pop()
  }
  return tokens.join(' ')
}

/**
 * Translates token-by-token, preserving latin/numeric tokens. Unknown Arabic is kept
 * verbatim by default; pass `{ romanise: true }` for English output, where leftover
 * Arabic script would be worse than an approximate romanisation.
 */
export const translateName = (
  nameAr: string,
  opts: { romanise?: boolean } = {},
): string =>
  nameAr
    .split(/\s+/)
    .filter((t) => t.length > 0)
    .map((token) => {
      if (isLatinOrNumeric(token)) return token
      const hit = translateTerm(token)
      if (hit) return hit
      return opts.romanise ? transliterate(token) : token
    })
    .filter((t) => t.length > 0)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()

/** English display name: romanised, with dangling unit words removed. */
export const toEnglishName = (nameAr: string): string =>
  stripTrailingUnits(translateName(nameAr, { romanise: true }))
```

- [ ] **Step 3: Write `enrich-provider.ts`**

It holds the interface plus BOTH providers and the selector. `TemplateProvider` is the
default; `GeminiProvider` activates only when `GEMINI_API_KEY` is present.

```ts
import { GoogleGenAI } from '@google/genai'
import { GEMINI_MODEL } from './config'
import { toEnglishName, transliterate } from './glossary'
import type { FamilyCopy } from './types'

export interface FamilyEnrichInput {
  baseNameAr: string
  brandAr: string | null
  categoryNameAr: string
  variantAxis: string | null
  sampleNamesAr: string[]
}

export interface EnrichmentProvider {
  enrichFamily(input: FamilyEnrichInput): Promise<FamilyCopy>
}

const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    nameEn: { type: 'string' },
    descriptionAr: { type: 'string' },
    descriptionEn: { type: 'string' },
    keywords: { type: 'array', items: { type: 'string' } },
    specKeys: { type: 'array', items: { type: 'string' } },
  },
  required: ['nameEn', 'descriptionAr', 'descriptionEn', 'keywords', 'specKeys'],
} as const

const prompt = (i: FamilyEnrichInput): string => `
أنت كاتب محتوى تقني متخصص في قطع غيار المصاعد الكهربائية في السوق المصري.

الفئة: ${i.categoryNameAr}
اسم المنتج الأساسي: ${i.baseNameAr}
الماركة: ${i.brandAr ?? 'غير محددة'}
أمثلة على المقاسات المتاحة: ${i.sampleNamesAr.slice(0, 6).join(' | ')}

اكتب:
1. nameEn: اسم إنجليزي تجاري دقيق للمنتج (بدون المقاس).
2. descriptionAr: وصف عربي من 60 إلى 90 كلمة يشرح الاستخدام، الخامة، ومعايير الجودة،
   موجّه لفنيي وشركات تركيب المصاعد. لا تخترع أرقام مواصفات غير معطاة. لا تذكر أي اسم شركة منافسة.
3. descriptionEn: نفس المحتوى بالإنجليزية من 60 إلى 90 كلمة.
4. keywords: من 5 إلى 8 كلمات مفتاحية مختلطة عربي/إنجليزي يبحث بها المشترون.
5. specKeys: أسماء الخصائص التقنية المناسبة لهذا المنتج بالإنجليزية.

أعد النتيجة بصيغة JSON فقط.`

export class GeminiProvider implements EnrichmentProvider {
  private client: GoogleGenAI

  constructor(apiKey: string) {
    this.client = new GoogleGenAI({ apiKey })
  }

  async enrichFamily(input: FamilyEnrichInput): Promise<FamilyCopy> {
    let lastError: unknown
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const res = await this.client.models.generateContent({
          model: GEMINI_MODEL,
          contents: prompt(input),
          config: {
            responseMimeType: 'application/json',
            responseSchema: RESPONSE_SCHEMA as unknown as Record<string, unknown>,
            temperature: 0.7,
          },
        })
        const parsed = JSON.parse(res.text ?? '{}') as FamilyCopy
        if (!parsed.nameEn || !parsed.descriptionAr || !parsed.descriptionEn) {
          throw new Error('incomplete generation')
        }
        return {
          nameEn: parsed.nameEn.trim(),
          descriptionAr: parsed.descriptionAr.trim(),
          descriptionEn: parsed.descriptionEn.trim(),
          keywords: (parsed.keywords ?? []).map((k) => k.trim()).filter(Boolean),
          specKeys: (parsed.specKeys ?? []).map((k) => k.trim()).filter(Boolean),
        }
      } catch (err) {
        lastError = err
        await new Promise((r) => setTimeout(r, 1500 * attempt))
      }
    }
    throw new Error(`enrichment failed: ${String(lastError)}`)
  }
}

/**
 * Deterministic, key-free default. Composes copy from the family's own facts via the
 * domain glossary. Formulaic by design — the honest trade for needing no external API.
 */
export class TemplateProvider implements EnrichmentProvider {
  async enrichFamily(i: FamilyEnrichInput): Promise<FamilyCopy> {
    // English output is romanised: leftover Arabic script inside an English name or
    // sentence is worse than an approximate transliteration.
    const nameEn = toEnglishName(i.baseNameAr) || transliterate(i.baseNameAr)
    const brandAr = i.brandAr?.trim() || null
    const brandEn = brandAr ? toEnglishName(brandAr) : null
    const categoryEn = toEnglishName(i.categoryNameAr)

    const brandClauseAr = brandAr ? ` من إنتاج ${brandAr}` : ''
    const brandClauseEn = brandEn ? ` supplied by ${brandEn}` : ''
    const axisClauseAr = i.variantAxis
      ? ` ويتوفر البند بأكثر من مقاس ليناسب اختلاف أحمال وسرعات التشغيل.`
      : ''
    const axisClauseEn = i.variantAxis
      ? ' The part is available in multiple sizes to suit different operating loads and speeds.'
      : ''

    const descriptionAr =
      `${i.baseNameAr}${brandClauseAr} ضمن فئة ${i.categoryNameAr} لقطع غيار المصاعد الكهربائية. ` +
      `يُستخدم هذا البند في أعمال التركيب والصيانة وفق المواصفات القياسية المتعارف عليها في السوق المصري، ` +
      `ويُورَّد بحالة جديدة وجاهزة للتركيب.${axisClauseAr} ` +
      `للاستفسار عن التوافق مع موديل مصعد بعينه يرجى التواصل مع فريق المبيعات.`

    const descriptionEn =
      `${nameEn}${brandClauseEn}, part of the ${categoryEn} category of elevator spare parts. ` +
      `It is used in installation and maintenance work to the standard specifications common in the ` +
      `Egyptian market, and is supplied new and ready to install.${axisClauseEn} ` +
      `Contact the sales team to confirm compatibility with a specific elevator model.`

    const keywords = [
      i.baseNameAr, nameEn, i.categoryNameAr,
      ...(brandAr ? [brandAr] : []), ...(brandEn ? [brandEn] : []),
      'قطع غيار مصاعد', 'elevator spare parts',
    ].filter((k) => k.trim().length > 0)

    return {
      nameEn,
      descriptionAr: descriptionAr.replace(/\s+/g, ' ').trim(),
      descriptionEn: descriptionEn.replace(/\s+/g, ' ').trim(),
      keywords: [...new Set(keywords)],
      specKeys: i.variantAxis ? [i.variantAxis] : [],
    }
  }
}

/** Gemini when a key is present, otherwise the deterministic template generator. */
export const selectProvider = (): EnrichmentProvider => {
  const apiKey = process.env.GEMINI_API_KEY
  if (apiKey) {
    console.log('enrichment provider: Gemini')
    return new GeminiProvider(apiKey)
  }
  console.log('enrichment provider: template (no GEMINI_API_KEY set)')
  return new TemplateProvider()
}
```

- [ ] **Step 4: Write `stage4-enrich.ts`**

```ts
import { readFileSync } from 'node:fs'
import { PATHS } from './config'
import { selectProvider, type EnrichmentProvider } from './enrich-provider'
import { appendJsonl, readJsonl, writeJsonl } from './jsonl'
import { extractVariantTokens } from './stage3-group'
import type { CategoryNode, EnrichedProduct, Family, FamilyCopy, RawProduct } from './types'

export const truncateMeta = (input: string, max: number): string => {
  const clean = input.replace(/\s+/g, ' ').trim()
  if (clean.length <= max) return clean
  const cut = clean.slice(0, max)
  const boundary = cut.lastIndexOf(' ')
  return (boundary > max * 0.6 ? cut.slice(0, boundary) : cut).trim()
}

export const buildMetaTitle = (nameAr: string, brandAr: string | null): string => {
  const base = brandAr ? `${nameAr} - ${brandAr}` : nameAr
  return truncateMeta(base, 60)
}

export const specializeVariant = (
  product: RawProduct,
  family: Family,
  copy: FamilyCopy,
): EnrichedProduct => {
  const { tokens } = extractVariantTokens(product.nameAr)
  const variantValue = tokens[0] ?? null
  const axis = family.variantAxis ?? 'variant'

  // The Arabic name already carries its measurement (that is where variantValue came
  // from), so only the English name needs a variant suffix.
  const suffixEn = variantValue ? ` ${variantValue}` : ''

  const descriptionAr = variantValue
    ? `${copy.descriptionAr} هذا الإصدار بمقاس ${variantValue}.`
    : copy.descriptionAr
  const descriptionEn = variantValue
    ? `${copy.descriptionEn} This variant is supplied in size ${variantValue}.`
    : copy.descriptionEn

  const specifications: Record<string, string> = {}
  if (variantValue) specifications[axis] = variantValue
  if (product.modelAr) specifications.model = product.modelAr
  if (product.brandAr) specifications.brand = product.brandAr

  return {
    ...product,
    // The family's category wins: most products arrive with no category of their own
    // and inherit it from their categorised siblings (Stage 3).
    categoryPath: family.categoryPath,
    familySlug: family.familySlug,
    nameEn: `${copy.nameEn}${suffixEn}`.trim(),
    descriptionAr,
    descriptionEn,
    metaTitle: buildMetaTitle(`${copy.nameEn}${suffixEn}`, product.brandAr),
    metaTitleAr: buildMetaTitle(product.nameAr, product.brandAr),
    metaDescription: truncateMeta(descriptionEn, 160),
    metaDescriptionAr: truncateMeta(descriptionAr, 160),
    keywords: [...new Set([...copy.keywords, product.nameAr])],
    specifications,
    images: [], // populated by Stage 5
  }
}

export const runEnrich = async (provider?: EnrichmentProvider): Promise<void> => {
  const engine = provider ?? selectProvider()

  const products = readJsonl<RawProduct>(PATHS.productsRaw)
  const families = readJsonl<Family>(PATHS.families)
  const tree = JSON.parse(readFileSync(PATHS.categoryTree, 'utf8')) as CategoryNode[]
  const categoryName = new Map(tree.map((c) => [c.path, c.nameAr]))
  const bySlug = new Map(products.map((p) => [p.slug, p]))

  // Resume support: skip families already present in the output file.
  const existing = readJsonl<EnrichedProduct>(PATHS.enriched)
  const doneFamilies = new Set(existing.map((e) => e.familySlug))
  const out: EnrichedProduct[] = [...existing]

  let n = 0
  for (const family of families) {
    n++
    if (doneFamilies.has(family.familySlug)) continue
    const members = family.memberSlugs.map((s) => bySlug.get(s)).filter((p): p is RawProduct => Boolean(p))
    if (members.length === 0) continue

    let copy: FamilyCopy
    try {
      copy = await engine.enrichFamily({
        baseNameAr: family.baseNameAr,
        brandAr: family.brandAr,
        categoryNameAr: categoryName.get(family.categoryPath) ?? '',
        variantAxis: family.variantAxis,
        sampleNamesAr: members.map((m) => m.nameAr),
      })
    } catch (err) {
      appendJsonl(PATHS.failures, {
        stage: 'enrich', url: family.familySlug,
        reason: String(err), at: new Date().toISOString(),
      })
      continue
    }

    for (const member of members) out.push(specializeVariant(member, family, copy))
    if (n % 25 === 0) {
      writeJsonl(PATHS.enriched, out)
      console.log(`  ${n}/${families.length} families, ${out.length} products enriched`)
    }
  }

  writeJsonl(PATHS.enriched, out)
  console.log(`enrich complete: ${out.length} products from ${families.length} families`)
}
```

- [ ] **Step 5: Run the test to verify it passes**

Run: `node --import tsx --test scripts/catalog-import/__tests__/enrich.test.ts`
Expected: PASS, 8 tests

- [ ] **Step 6: Extend the glossary from the real data**

Before enriching, find the Arabic tokens the glossary does not yet cover, so English
names are not littered with untranslated words:

```bash
node --import tsx -e "
const { readJsonl } = require('./scripts/catalog-import/jsonl')
const { PATHS } = require('./scripts/catalog-import/config')
const { GLOSSARY } = require('./scripts/catalog-import/glossary')
const counts = new Map()
for (const f of readJsonl(PATHS.families)) {
  for (const t of String(f.baseNameAr).split(/\s+/)) {
    if (!t || /^[A-Za-z0-9./-]+$/.test(t) || GLOSSARY[t]) continue
    counts.set(t, (counts.get(t) ?? 0) + 1)
  }
}
console.log([...counts.entries()].sort((a,b)=>b[1]-a[1]).slice(0,40))
"
```

Add every term you can confidently identify as an elevator-domain word to `GLOSSARY`.
**Do not guess** — leave a term out rather than invent a translation; unmatched tokens
fall through to Arabic by design. Re-run `glossary.test.ts` afterwards.

- [ ] **Step 7: Register the command and run enrichment**

Add to `run.ts` `COMMANDS`: `enrich: () => runEnrich(),` with `import { runEnrich } from './stage4-enrich'`.

Smoke-test on a slice first:

```bash
cp catalog-data/raw/families.jsonl /tmp/families-full.jsonl
head -20 /tmp/families-full.jsonl > catalog-data/raw/families.jsonl
npm run catalog:enrich
head -2 catalog-data/raw/products.enriched.jsonl | python3 -m json.tool
```

Expected: logs `enrichment provider: template (no GEMINI_API_KEY set)`. Read the output.
Check the English names are real words rather than transliteration soup, and that the
Arabic reads as coherent Egyptian-market product copy. Extend the glossary and re-run
if names look wrong.

Then restore and run fully:

```bash
cp /tmp/families-full.jsonl catalog-data/raw/families.jsonl
rm catalog-data/raw/products.enriched.jsonl
npm run catalog:enrich
```

- [ ] **Step 8: Commit**

```bash
git add scripts/catalog-import
git commit -m "feat(catalog): stage 4 enrichment with template provider, glossary and gemini path"
```

---

## Task 6: Stage 5 — media download, dedupe, and risk tagging

**Files:**
- Create: `scripts/catalog-import/stage5-media.ts`
- Create: `scripts/catalog-import/__tests__/media.test.ts`
- Modify: `scripts/catalog-import/run.ts`

**Interfaces:**
- Consumes: `EnrichedProduct`, `ImageRecord`, `fetchBinary`
- Produces: `classifyOrigin(url): { originType: OriginType; reuseRisk: ReuseRisk }`, `mediaPathFor(familySlug, index): string`, `runMedia()`

**External images:** Web-search sourcing needs a search API key, which this project does not have. Stage 5 therefore reads an optional `catalog-data/raw/external-candidates.json` of shape `Record<familySlug, string[]>` and downloads whatever it finds there. When the file is absent the stage logs `external candidates: none — skipping` and the Report sheet records the gap. Populating that file (via a search API or manual curation) is deliberately out of scope; this task must not silently pretend external coverage exists.

- [ ] **Step 1: Write the failing test**

Create `scripts/catalog-import/__tests__/media.test.ts`:

```ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { classifyOrigin, mediaPathFor } from '../stage5-media'

test('classifyOrigin marks egylifts images as high-risk competitor content', () => {
  const c = classifyOrigin('https://egylifts.com/image/cache/catalog/x.jpg')
  assert.equal(c.originType, 'competitor')
  assert.equal(c.reuseRisk, 'high')
})

test('classifyOrigin marks known manufacturer domains as low risk', () => {
  const c = classifyOrigin('https://www.fujielectric.com/products/img/inverter.jpg')
  assert.equal(c.originType, 'manufacturer')
  assert.equal(c.reuseRisk, 'low')
})

test('classifyOrigin marks marketplaces as medium risk', () => {
  assert.equal(classifyOrigin('https://www.alibaba.com/p/img.jpg').reuseRisk, 'medium')
})

test('classifyOrigin defaults unknown domains to medium risk', () => {
  const c = classifyOrigin('https://random-shop.example/img.jpg')
  assert.equal(c.originType, 'unknown')
  assert.equal(c.reuseRisk, 'medium')
})

test('mediaPathFor builds a zero-padded relative path', () => {
  assert.equal(mediaPathFor('guide-rail-9mm', 0), 'media/products/guide-rail-9mm/01.webp')
  assert.equal(mediaPathFor('guide-rail-9mm', 9, true), 'media/external/guide-rail-9mm/10.webp')
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --import tsx --test scripts/catalog-import/__tests__/media.test.ts`
Expected: FAIL — `Cannot find module '../stage5-media'`

- [ ] **Step 3: Write `stage5-media.ts`**

```ts
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import sharp from 'sharp'
import { PATHS } from './config'
import { fetchBinary } from './http'
import { appendJsonl, readJsonl, writeJsonl } from './jsonl'
import type { EnrichedProduct, ImageRecord, OriginType, ReuseRisk } from './types'

const MANUFACTURER_DOMAINS = [
  'fujielectric.com', 'schneider-electric.com', 'chintglobal.com', 'ls-electric.com',
  'mitsubishielectric.com', 'sicor-spa.it', 'togami-elec.co.jp', 'wittur.com', 'sematic.com',
]
const MARKETPLACE_DOMAINS = ['alibaba.com', 'made-in-china.com', 'amazon.', 'aliexpress.com', 'ebay.']

export const classifyOrigin = (url: string): { originType: OriginType; reuseRisk: ReuseRisk } => {
  const host = (() => {
    try { return new URL(url).hostname.toLowerCase() } catch { return '' }
  })()
  if (host.includes('egylifts.com')) return { originType: 'competitor', reuseRisk: 'high' }
  if (MANUFACTURER_DOMAINS.some((d) => host.includes(d))) return { originType: 'manufacturer', reuseRisk: 'low' }
  if (MARKETPLACE_DOMAINS.some((d) => host.includes(d))) return { originType: 'marketplace', reuseRisk: 'medium' }
  return { originType: 'unknown', reuseRisk: 'medium' }
}

export const mediaPathFor = (familySlug: string, index: number, external = false): string =>
  `media/${external ? 'external' : 'products'}/${familySlug}/${String(index + 1).padStart(2, '0')}.webp`

const download = async (
  url: string, familySlug: string, index: number, external: boolean,
  byHash: Map<string, ImageRecord>,
): Promise<ImageRecord | null> => {
  const buf = await fetchBinary(url)
  const sha256 = createHash('sha256').update(buf).digest('hex')

  const seen = byHash.get(sha256)
  if (seen) {
    if (!seen.usedByFamilies.includes(familySlug)) seen.usedByFamilies.push(familySlug)
    return seen
  }

  const relPath = mediaPathFor(familySlug, index, external)
  const absPath = resolve(PATHS.data, relPath)
  mkdirSync(dirname(absPath), { recursive: true })
  const image = sharp(buf)
  const meta = await image.metadata()
  await image.webp({ quality: 82 }).toFile(absPath)

  const { originType, reuseRisk } = classifyOrigin(url)
  const record: ImageRecord = {
    path: relPath, sha256, sourceUrl: url, originType, reuseRisk,
    width: meta.width ?? 0, height: meta.height ?? 0, usedByFamilies: [familySlug],
  }
  byHash.set(sha256, record)
  return record
}

export const runMedia = async (): Promise<void> => {
  const products = readJsonl<EnrichedProduct>(PATHS.enriched)
  const byHash = new Map<string, ImageRecord>()
  for (const r of readJsonl<ImageRecord>(PATHS.images)) byHash.set(r.sha256, r)

  const externalFile = resolve(PATHS.raw, 'external-candidates.json')
  const external: Record<string, string[]> = existsSync(externalFile)
    ? (JSON.parse(readFileSync(externalFile, 'utf8')) as Record<string, string[]>)
    : {}
  if (Object.keys(external).length === 0) console.log('external candidates: none — skipping')

  const doneFamilies = new Set<string>()
  let downloaded = 0
  let failed = 0

  for (const product of products) {
    const urls = [...product.imageUrls]
    if (!doneFamilies.has(product.familySlug)) {
      urls.push(...(external[product.familySlug] ?? []))
      doneFamilies.add(product.familySlug)
    }

    const paths: string[] = []
    let i = 0
    for (const url of urls) {
      const isExternal = !url.includes('egylifts.com')
      const relPath = mediaPathFor(product.familySlug, i, isExternal)
      const existing = [...byHash.values()].find((r) => r.sourceUrl === url)
      if (existing) {
        if (!existing.usedByFamilies.includes(product.familySlug)) {
          existing.usedByFamilies.push(product.familySlug)
        }
        paths.push(existing.path)
        i++
        continue
      }
      if (existsSync(resolve(PATHS.data, relPath))) { paths.push(relPath); i++; continue }
      try {
        const record = await download(url, product.familySlug, i, isExternal, byHash)
        if (record) { paths.push(record.path); downloaded++ }
      } catch (err) {
        failed++
        appendJsonl(PATHS.failures, {
          stage: 'media', url, reason: String(err), at: new Date().toISOString(),
        })
      }
      i++
    }
    product.images = paths
  }

  writeJsonl(PATHS.enriched, products)
  writeJsonl(PATHS.images, [...byHash.values()])
  const withoutImage = products.filter((p) => p.images.length === 0).length
  console.log(
    `media complete: ${downloaded} downloaded, ${byHash.size} unique images, ` +
    `${failed} failed, ${withoutImage} products WITHOUT an image`,
  )
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `node --import tsx --test scripts/catalog-import/__tests__/media.test.ts`
Expected: PASS, 5 tests

- [ ] **Step 5: Register the command and run it**

Add to `run.ts` `COMMANDS`: `media: runMedia,` with `import { runMedia } from './stage5-media'`.

Run: `npm run catalog:media`
Expected: ~860 unique images, and an explicit count of products without an image. Record that number — it goes in the handoff summary.

- [ ] **Step 6: Commit**

```bash
git add scripts/catalog-import catalog-data/media
git commit -m "feat(catalog): stage 5 media download, dedupe, webp conversion and risk tagging"
```

---

## Task 7: Stage 6 — emit the Excel workbook

**Files:**
- Create: `scripts/catalog-import/stage6-emit.ts`
- Create: `scripts/catalog-import/__tests__/emit.test.ts`
- Modify: `scripts/catalog-import/run.ts`

**Interfaces:**
- Consumes: `CategoryNode`, `EnrichedProduct`, `Family`, `ImageRecord`
- Produces: `buildCategoryRows(tree)`, `buildProductRows(products, tree)`, `buildReportRows(...)`, `runEmit()`

- [ ] **Step 1: Write the failing test**

Create `scripts/catalog-import/__tests__/emit.test.ts`:

```ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildCategorySlugs, buildCategoryRows, buildProductRows } from '../stage6-emit'
import type { CategoryNode, EnrichedProduct } from '../types'

const tree: CategoryNode[] = [
  { path: '231', id: '231', parentPath: null, level: 1, nameAr: 'ماكينات', slug: 'makinat', order: 0 },
  { path: '231_232', id: '232', parentPath: '231', level: 2, nameAr: 'متغيرة', slug: 'motaghayera', order: 1 },
]

const product = {
  sourceUrl: 'https://egylifts.com/wire-05',
  sourceProductId: null,
  slug: 'wire-05',
  nameAr: 'لفة سلك 0.5 مم',
  nameEn: 'Elevator Wire Roll 0.5',
  modelAr: 'M1',
  descAr: null,
  brandAr: 'الجمل',
  stock: 10,
  priceEGP: 350,
  imageUrls: ['https://egylifts.com/a.jpg'],
  categoryPath: '231_232',
  familySlug: 'wire',
  descriptionAr: 'وصف',
  descriptionEn: 'desc',
  metaTitle: 'T', metaTitleAr: 'ت',
  metaDescription: 'D', metaDescriptionAr: 'د',
  keywords: ['a', 'b'],
  specifications: { mm: '0.5' },
  images: ['media/products/wire/01.webp'],
} satisfies EnrichedProduct

test('buildCategoryRows resolves parentPath to a parent slug', () => {
  const rows = buildCategoryRows(tree)
  assert.equal(rows[0].parentSlug, '')
  assert.equal(rows[1].parentSlug, rows[0].slug)
})

test('category slugs are readable english, not the raw category-<path> fallback', () => {
  const rows = buildCategoryRows([
    { path: '231', id: '231', parentPath: null, level: 1, nameAr: 'ماكينات', slug: 'category-231', order: 0 },
  ])
  assert.equal(rows[0].slug, 'traction-machines')
  assert.ok(!rows[0].slug.startsWith('category-'))
})

test('bare-number size categories are qualified by their parent, and never collide', () => {
  const slugs = buildCategorySlugs([
    { path: '223', id: '223', parentPath: null, level: 1, nameAr: 'دليل', slug: '', order: 0 },
    { path: '223_225', id: '225', parentPath: '223', level: 2, nameAr: '16 مم', slug: '16', order: 1 },
    { path: '231', id: '231', parentPath: null, level: 1, nameAr: 'حبل', slug: '', order: 2 },
    { path: '231_226', id: '226', parentPath: '231', level: 2, nameAr: '16 مم', slug: '16', order: 3 },
  ])
  assert.equal(slugs.get('223_225'), 'guide-rail-16')
  assert.equal(slugs.get('231_226'), 'rope-16')
  assert.equal(new Set([...slugs.values()]).size, 4)
})

test('buildProductRows maps categoryPath to the regenerated category slug', () => {
  const rows = buildProductRows([product], tree)
  assert.equal(rows[0].categorySlug, buildCategorySlugs(tree).get('231_232'))
})

test('buildProductRows serialises specifications and images as JSON', () => {
  const row = buildProductRows([product], tree)[0]
  assert.deepEqual(JSON.parse(row.specifications), { mm: '0.5' })
  assert.deepEqual(JSON.parse(row.images), ['media/products/wire/01.webp'])
})

test('buildProductRows joins keywords as a comma separated string', () => {
  assert.equal(buildProductRows([product], tree)[0].keywords, 'a, b')
})

test('buildProductRows carries the scraped price through', () => {
  assert.equal(buildProductRows([product], tree)[0].scrapedPriceEGP, 350)
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `node --import tsx --test scripts/catalog-import/__tests__/emit.test.ts`
Expected: FAIL — `Cannot find module '../stage6-emit'`

- [ ] **Step 3: Write `stage6-emit.ts`**

```ts
import { mkdirSync, readFileSync } from 'node:fs'
import * as XLSX from 'xlsx'
import { PATHS } from './config'
import { toEnglishName } from './glossary'
import { readJsonl } from './jsonl'
import { slugify } from './slug'
import type { CategoryNode, EnrichedProduct, Failure, Family, ImageRecord } from './types'

/**
 * Category slugs become URLs, so they must be readable English — Stage 0's raw slug is
 * usually the `category-223_224` fallback (Arabic slugifies to nothing) or a bare
 * number like `16` for "16 مم". Regenerate from the glossary here, disambiguating
 * children with their parent's name so sibling size categories don't collide.
 */
export const buildCategorySlugs = (tree: CategoryNode[]): Map<string, string> => {
  const englishByPath = new Map(tree.map((c) => [c.path, toEnglishName(c.nameAr)]))
  const taken = new Set<string>()
  const slugByPath = new Map<string, string>()

  // Parents first, so a child can borrow its parent's already-resolved English name.
  for (const c of [...tree].sort((a, b) => a.level - b.level || a.path.localeCompare(b.path))) {
    const own = slugify(englishByPath.get(c.path) ?? '')
    const parentEn = c.parentPath ? englishByPath.get(c.parentPath) ?? '' : ''
    // A bare-number or empty slug is meaningless alone; qualify it with the parent.
    const needsParent = own.length === 0 || /^\d+$/.test(own)
    const base = needsParent && parentEn ? slugify(`${parentEn} ${own}`) : own
    let candidate = base.length > 0 ? base : `category-${c.path}`
    let n = 2
    while (taken.has(candidate)) candidate = `${base || `category-${c.path}`}-${n++}`
    taken.add(candidate)
    slugByPath.set(c.path, candidate)
  }
  return slugByPath
}

export const buildCategoryRows = (tree: CategoryNode[]) => {
  const slugByPath = buildCategorySlugs(tree)
  const rows = tree.map((c) => ({
    slug: slugByPath.get(c.path) as string,
    name: toEnglishName(c.nameAr) || (slugByPath.get(c.path) as string).replace(/-/g, ' '),
    nameAr: c.nameAr,
    description: '',
    descriptionAr: '',
    parentSlug: c.parentPath ? (slugByPath.get(c.parentPath) ?? '') : '',
    level: c.level,
    order: c.order,
    image: '',
    sourcePath: c.path,
  }))
  // Products whose family had no categorised member land here rather than being
  // dropped. Stage 3 assigns them the UNCATEGORIZED path.
  rows.push({
    slug: 'uncategorized',
    name: 'Uncategorized',
    nameAr: 'غير مصنف',
    description: '',
    descriptionAr: '',
    parentSlug: '',
    level: 1,
    order: 999,
    image: '',
    sourcePath: 'uncategorized',
  })
  return rows
}

export const buildProductRows = (products: EnrichedProduct[], tree: CategoryNode[]) => {
  const slugByPath = buildCategorySlugs(tree)
  return products.map((p) => ({
    slug: p.slug,
    sku: p.modelAr ?? '',
    sourceUrl: p.sourceUrl,
    sourceProductId: p.sourceProductId ?? '',
    name: p.nameEn,
    nameAr: p.nameAr,
    description: p.descriptionEn,
    descriptionAr: p.descriptionAr,
    brand: p.brandAr ?? '',
    categorySlug: slugByPath.get(p.categoryPath) ?? 'uncategorized',
    familySlug: p.familySlug,
    specifications: JSON.stringify(p.specifications),
    images: JSON.stringify(p.images),
    metaTitle: p.metaTitle,
    metaTitleAr: p.metaTitleAr,
    metaDescription: p.metaDescription,
    metaDescriptionAr: p.metaDescriptionAr,
    keywords: p.keywords.join(', '),
    scrapedPriceEGP: p.priceEGP ?? '',
    sourceStock: p.stock ?? '',
    scrapedAt: new Date().toISOString().slice(0, 10),
  }))
}

export const buildReportRows = (
  tree: CategoryNode[], products: EnrichedProduct[],
  images: ImageRecord[], families: Family[], failures: Failure[],
) => {
  const byStage = failures.reduce<Record<string, number>>((acc, f) => {
    acc[f.stage] = (acc[f.stage] ?? 0) + 1
    return acc
  }, {})
  return [
    { metric: 'categories', value: tree.length },
    { metric: 'products', value: products.length },
    { metric: 'families', value: families.length },
    { metric: 'unique images', value: images.length },
    { metric: 'products without image', value: products.filter((p) => p.images.length === 0).length },
    { metric: 'products without brand', value: products.filter((p) => !p.brandAr).length },
    {
      metric: 'products left uncategorized',
      value: products.filter((p) => p.categoryPath === 'uncategorized').length,
    },
    { metric: 'products without price', value: products.filter((p) => p.priceEGP === null).length },
    { metric: 'images high reuse risk', value: images.filter((i) => i.reuseRisk === 'high').length },
    { metric: 'images low reuse risk', value: images.filter((i) => i.reuseRisk === 'low').length },
    ...Object.entries(byStage).map(([stage, value]) => ({ metric: `failures: ${stage}`, value })),
  ]
}

export const runEmit = async (): Promise<void> => {
  const tree = JSON.parse(readFileSync(PATHS.categoryTree, 'utf8')) as CategoryNode[]
  const products = readJsonl<EnrichedProduct>(PATHS.enriched)
  const images = readJsonl<ImageRecord>(PATHS.images)
  const families = readJsonl<Family>(PATHS.families)
  const failures = readJsonl<Failure>(PATHS.failures)

  const book = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(buildCategoryRows(tree)), 'Categories')
  XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(buildProductRows(products, tree)), 'Products')
  XLSX.utils.book_append_sheet(
    book,
    XLSX.utils.json_to_sheet(images.map((i) => ({ ...i, usedByFamilies: i.usedByFamilies.join(', ') }))),
    'Images',
  )
  XLSX.utils.book_append_sheet(
    book,
    XLSX.utils.json_to_sheet(families.map((f) => ({ ...f, memberSlugs: f.memberSlugs.join(', ') }))),
    'Families',
  )
  XLSX.utils.book_append_sheet(
    book,
    XLSX.utils.json_to_sheet(buildReportRows(tree, products, images, families, failures)),
    'Report',
  )

  mkdirSync(PATHS.excel, { recursive: true })
  XLSX.writeFile(book, PATHS.workbook)
  console.log(`emit complete: ${PATHS.workbook}`)
  for (const row of buildReportRows(tree, products, images, families, failures)) {
    console.log(`  ${row.metric}: ${row.value}`)
  }
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `node --import tsx --test scripts/catalog-import/__tests__/emit.test.ts`
Expected: PASS, 5 tests

- [ ] **Step 5: Register the command and emit the workbook**

Add to `run.ts` `COMMANDS`: `emit: runEmit,` with `import { runEmit } from './stage6-emit'`.

Run: `npm run catalog:emit`
Expected: writes `catalog-data/excel/montra-catalog.xlsx` and prints the full report.

Verify all five sheets exist:

```bash
node --import tsx -e "const X=require('xlsx');const b=X.readFile('catalog-data/excel/montra-catalog.xlsx');console.log(b.SheetNames, X.utils.sheet_to_json(b.Sheets.Products).length)"
```

Expected: `[ 'Categories', 'Products', 'Images', 'Families', 'Report' ]` and a product count matching the enrich stage.

- [ ] **Step 6: Commit**

```bash
git add scripts/catalog-import catalog-data/excel
git commit -m "feat(catalog): stage 6 excel workbook emission"
```

---

## Task 8: The guarded seeder

**Files:**
- Create: `backend/prisma/seed-catalog.ts`
- Create: `backend/test/seed-catalog.spec.ts`
- Modify: `backend/package.json`

**Interfaces:**
- Consumes: the workbook produced by Task 7
- Produces: `readWorkbook(path)`, `validateRows(categories, products)`, `sortCategoriesParentFirst(rows)`, `assertSafeToWipe(prisma)`, `seedCatalog(opts)`

- [ ] **Step 1: Write the failing test**

Create `backend/test/seed-catalog.spec.ts`:

```ts
import { sortCategoriesParentFirst, validateRows } from '../prisma/seed-catalog'
import type { CategoryRow, ProductRow } from '../prisma/seed-catalog'

const cat = (slug: string, parentSlug: string): CategoryRow => ({
  slug, name: slug, nameAr: slug, description: '', descriptionAr: '',
  parentSlug, level: parentSlug ? 2 : 1, order: 0, image: '', sourcePath: slug,
})

const prod = (slug: string, categorySlug: string): ProductRow => ({
  slug, sku: '', sourceUrl: '', sourceProductId: '', name: `n-${slug}`, nameAr: `ن-${slug}`,
  description: 'd', descriptionAr: 'د', brand: '', categorySlug, familySlug: 'f',
  specifications: '{}', images: '[]', metaTitle: '', metaTitleAr: '',
  metaDescription: '', metaDescriptionAr: '', keywords: '',
  scrapedPriceEGP: '', sourceStock: '', scrapedAt: '2026-07-20',
})

describe('seed-catalog', () => {
  it('orders parents before their children', () => {
    const sorted = sortCategoriesParentFirst([cat('child', 'parent'), cat('parent', '')])
    expect(sorted.map((c) => c.slug)).toEqual(['parent', 'child'])
  })

  it('throws when a category cycle makes ordering impossible', () => {
    expect(() => sortCategoriesParentFirst([cat('a', 'b'), cat('b', 'a')])).toThrow(/cycle/i)
  })

  it('rejects a product referencing an unknown category', () => {
    const errors = validateRows([cat('parent', '')], [prod('p1', 'ghost')])
    expect(errors).toContainEqual(expect.stringMatching(/unknown category.*ghost/i))
  })

  it('rejects duplicate product slugs', () => {
    const errors = validateRows([cat('parent', '')], [prod('dup', 'parent'), prod('dup', 'parent')])
    expect(errors).toContainEqual(expect.stringMatching(/duplicate product slug.*dup/i))
  })

  it('rejects a product with a blank name', () => {
    const errors = validateRows([cat('parent', '')], [{ ...prod('p1', 'parent'), name: '', nameAr: '' }])
    expect(errors).toContainEqual(expect.stringMatching(/missing.*name/i))
  })

  it('accepts a valid pair of sheets', () => {
    expect(validateRows([cat('parent', '')], [prod('p1', 'parent')])).toEqual([])
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `cd backend && npx jest test/seed-catalog.spec.ts`
Expected: FAIL — cannot find module `../prisma/seed-catalog`

- [ ] **Step 3: Write `backend/prisma/seed-catalog.ts`**

```ts
import { existsSync, readFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { resolve } from 'node:path'
import { PrismaClient } from '@prisma/client'
import * as XLSX from 'xlsx'

export interface CategoryRow {
  slug: string; name: string; nameAr: string; description: string; descriptionAr: string
  parentSlug: string; level: number; order: number; image: string; sourcePath: string
}

export interface ProductRow {
  slug: string; sku: string; sourceUrl: string; sourceProductId: string
  name: string; nameAr: string; description: string; descriptionAr: string
  brand: string; categorySlug: string; familySlug: string
  specifications: string; images: string
  metaTitle: string; metaTitleAr: string; metaDescription: string; metaDescriptionAr: string
  keywords: string; scrapedPriceEGP: number | string; sourceStock: number | string; scrapedAt: string
}

export const readWorkbook = (path: string): { categories: CategoryRow[]; products: ProductRow[] } => {
  const book = XLSX.readFile(path)
  return {
    categories: XLSX.utils.sheet_to_json<CategoryRow>(book.Sheets.Categories),
    products: XLSX.utils.sheet_to_json<ProductRow>(book.Sheets.Products),
  }
}

/** Topological order so a parent always exists before its children are inserted. */
export const sortCategoriesParentFirst = (rows: CategoryRow[]): CategoryRow[] => {
  const remaining = [...rows]
  const placed = new Set<string>()
  const sorted: CategoryRow[] = []
  while (remaining.length > 0) {
    const ready = remaining.filter((c) => !c.parentSlug || placed.has(c.parentSlug))
    if (ready.length === 0) {
      throw new Error(`category cycle or missing parent among: ${remaining.map((c) => c.slug).join(', ')}`)
    }
    for (const c of ready) { sorted.push(c); placed.add(c.slug) }
    for (const c of ready) remaining.splice(remaining.indexOf(c), 1)
  }
  return sorted
}

export const validateRows = (categories: CategoryRow[], products: ProductRow[]): string[] => {
  const errors: string[] = []
  const catSlugs = new Set(categories.map((c) => c.slug))

  const seenCat = new Set<string>()
  for (const c of categories) {
    if (!c.slug) errors.push('category with a blank slug')
    if (seenCat.has(c.slug)) errors.push(`duplicate category slug: ${c.slug}`)
    seenCat.add(c.slug)
    if (c.parentSlug && !catSlugs.has(c.parentSlug)) {
      errors.push(`category ${c.slug} references unknown parent: ${c.parentSlug}`)
    }
  }

  const seenProd = new Set<string>()
  for (const p of products) {
    if (!p.slug) errors.push('product with a blank slug')
    if (seenProd.has(p.slug)) errors.push(`duplicate product slug: ${p.slug}`)
    seenProd.add(p.slug)
    if (!p.name && !p.nameAr) errors.push(`product ${p.slug} is missing both name and nameAr`)
    if (!catSlugs.has(p.categorySlug)) {
      errors.push(`product ${p.slug} references unknown category: ${p.categorySlug}`)
    }
    for (const [field, raw] of [['specifications', p.specifications], ['images', p.images]] as const) {
      try { JSON.parse(raw || (field === 'images' ? '[]' : '{}')) } catch {
        errors.push(`product ${p.slug} has invalid JSON in ${field}`)
      }
    }
  }
  return errors
}

/** Refuses a wipe that would orphan real transaction history. */
export const assertSafeToWipe = async (prisma: PrismaClient): Promise<void> => {
  const [orderItems, listings] = await Promise.all([
    prisma.orderItem.count(),
    prisma.supplierListing.count(),
  ])
  if (orderItems > 0 || listings > 0) {
    throw new Error(
      `refusing --wipe: ${orderItems} order items and ${listings} supplier listings reference existing items. ` +
      'Delete or migrate them explicitly first.',
    )
  }
}

const confirm = async (expected: string): Promise<boolean> => {
  const rl = createInterface({ input: process.stdin, output: process.stdout })
  const answer = await new Promise<string>((r) => rl.question(`Type "${expected}" to continue: `, r))
  rl.close()
  return answer.trim() === expected
}

export const seedCatalog = async (opts: { workbook: string; wipe: boolean }): Promise<void> => {
  if (!existsSync(opts.workbook)) throw new Error(`workbook not found: ${opts.workbook}`)
  const prisma = new PrismaClient()
  try {
    const { categories, products } = readWorkbook(opts.workbook)
    const errors = validateRows(categories, products)
    if (errors.length > 0) {
      console.error(`workbook validation failed with ${errors.length} error(s):`)
      for (const e of errors.slice(0, 25)) console.error(`  - ${e}`)
      throw new Error('aborting before any database mutation')
    }
    console.log(`validated ${categories.length} categories and ${products.length} products`)

    if (opts.wipe) {
      await assertSafeToWipe(prisma)
      if (!(await confirm('WIPE CATALOG'))) throw new Error('wipe not confirmed — aborting')
      await prisma.item.deleteMany({})
      await prisma.category.deleteMany({})
      console.log('existing catalog deleted')
    }

    const idBySlug = new Map<string, string>()
    for (const c of sortCategoriesParentFirst(categories)) {
      const parentId = c.parentSlug ? idBySlug.get(c.parentSlug) : undefined
      const saved = await prisma.category.upsert({
        where: { slug: c.slug },
        update: {
          name: c.name, nameAr: c.nameAr, description: c.description || null,
          descriptionAr: c.descriptionAr || null, parentId: parentId ?? null,
          order: Number(c.order) || 0, image: c.image || null,
        },
        create: {
          slug: c.slug, name: c.name, nameAr: c.nameAr,
          description: c.description || null, descriptionAr: c.descriptionAr || null,
          parentId: parentId ?? null, order: Number(c.order) || 0, image: c.image || null,
        },
      })
      idBySlug.set(c.slug, saved.id)
    }
    console.log(`seeded ${idBySlug.size} categories`)

    let created = 0
    for (const p of products) {
      const categoryId = idBySlug.get(p.categorySlug)
      if (!categoryId) continue
      const existing = await prisma.item.findFirst({ where: { name: p.name, categoryId } })
      const data = {
        name: p.name || p.nameAr,
        nameAr: p.nameAr || null,
        description: p.description || null,
        descriptionAr: p.descriptionAr || null,
        categoryId,
        brand: p.brand || null,
        specifications: JSON.parse(p.specifications || '{}'),
        images: JSON.parse(p.images || '[]'),
      }
      if (existing) await prisma.item.update({ where: { id: existing.id }, data })
      else { await prisma.item.create({ data }); created++ }
    }
    console.log(`seeded ${products.length} items (${created} newly created)`)
  } finally {
    await prisma.$disconnect()
  }
}

if (require.main === module) {
  const workbook = process.env.CATALOG_WORKBOOK
    ?? resolve(__dirname, '../../catalog-data/excel/montra-catalog.xlsx')
  void seedCatalog({ workbook, wipe: process.argv.includes('--wipe') }).catch((err) => {
    console.error(err instanceof Error ? err.message : err)
    process.exit(1)
  })
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `cd backend && npx jest test/seed-catalog.spec.ts`
Expected: PASS, 6 tests

- [ ] **Step 5: Add the npm script**

Add to `backend/package.json` `"scripts"`:

```json
"prisma:seed:catalog": "npx ts-node prisma/seed-catalog.ts"
```

- [ ] **Step 6: Commit**

```bash
git add backend/prisma/seed-catalog.ts backend/test/seed-catalog.spec.ts backend/package.json
git commit -m "feat(catalog): guarded workbook seeder with validation and wipe safety"
```

---

## Task 9: End-to-end verification against the test database

**Files:**
- Create: `scripts/catalog-import/__tests__/workbook-integrity.test.ts`

**Interfaces:**
- Consumes: the emitted workbook and the media directory

- [ ] **Step 1: Write the integrity test**

This test asserts against the real emitted artifacts, so it must run after Task 7.

Create `scripts/catalog-import/__tests__/workbook-integrity.test.ts`:

```ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import * as XLSX from 'xlsx'
import { PATHS } from '../config'

const book = XLSX.readFile(PATHS.workbook)
const categories = XLSX.utils.sheet_to_json<Record<string, string>>(book.Sheets.Categories)
const products = XLSX.utils.sheet_to_json<Record<string, string>>(book.Sheets.Products)

test('the workbook has all five sheets', () => {
  assert.deepEqual(book.SheetNames, ['Categories', 'Products', 'Images', 'Families', 'Report'])
})

test('every product references a category that exists', () => {
  const slugs = new Set(categories.map((c) => c.slug))
  const orphans = products.filter((p) => !slugs.has(p.categorySlug))
  assert.equal(orphans.length, 0, `${orphans.length} orphaned products`)
})

test('the category tree has no cycles and every parent exists', () => {
  const slugs = new Set(categories.map((c) => c.slug))
  for (const c of categories) {
    if (c.parentSlug) assert.ok(slugs.has(c.parentSlug), `missing parent ${c.parentSlug}`)
    assert.notEqual(c.parentSlug, c.slug, `self-parenting category ${c.slug}`)
  }
})

test('product slugs are unique', () => {
  assert.equal(new Set(products.map((p) => p.slug)).size, products.length)
})

test('every image path in the workbook resolves to a real file', () => {
  const missing: string[] = []
  for (const p of products) {
    for (const rel of JSON.parse(p.images || '[]') as string[]) {
      if (!existsSync(resolve(PATHS.data, rel))) missing.push(rel)
    }
  }
  assert.equal(missing.length, 0, `${missing.length} missing files, e.g. ${missing.slice(0, 3).join(', ')}`)
})

test('every product has a non-empty name and meta description', () => {
  const bad = products.filter((p) => !p.name || !p.metaDescriptionAr)
  assert.equal(bad.length, 0, `${bad.length} products missing name or Arabic meta description`)
})

test('meta descriptions stay within 160 characters', () => {
  const tooLong = products.filter((p) => (p.metaDescriptionAr ?? '').length > 160)
  assert.equal(tooLong.length, 0, `${tooLong.length} over-length meta descriptions`)
})
```

- [ ] **Step 2: Run the integrity test**

Run: `node --import tsx --test scripts/catalog-import/__tests__/workbook-integrity.test.ts`
Expected: PASS, 7 tests. Any failure means a prior stage produced bad data — fix that stage and re-emit rather than patching the workbook.

- [ ] **Step 3: Start the test database**

Run: `cd backend && npm run test:db:up`
Expected: `mysql-test` container healthy on port 3307.

- [ ] **Step 4: Seed against the test database**

```bash
cd backend
DATABASE_URL="mysql://root:root@localhost:3307/montra_test" npx prisma migrate deploy
DATABASE_URL="mysql://root:root@localhost:3307/montra_test" npm run prisma:seed:catalog
```

Expected: validation passes, then `seeded N categories` and `seeded M items`, with N and M matching the Report sheet.

- [ ] **Step 5: Verify what landed in the database**

```bash
cd backend
DATABASE_URL="mysql://root:root@localhost:3307/montra_test" node --import tsx -e "
const { PrismaClient } = require('@prisma/client')
const p = new PrismaClient()
;(async () => {
  console.log('categories:', await p.category.count())
  console.log('items:', await p.item.count())
  console.log('roots:', await p.category.count({ where: { parentId: null } }))
  console.log('items with images:', await p.item.count({ where: { NOT: { images: { equals: null } } } }))
  const sample = await p.item.findFirst({ where: { nameAr: { not: null } }, include: { category: true } })
  console.log('sample:', sample?.name, '|', sample?.nameAr, '|', sample?.category.nameAr)
  await p.\$disconnect()
})()"
```

Expected: counts match the Report sheet, 7 root categories, and a sample item with populated Arabic name and a resolved category.

- [ ] **Step 6: Verify the wipe guard actually refuses**

```bash
cd backend
DATABASE_URL="mysql://root:root@localhost:3307/montra_test" node --import tsx -e "
const { PrismaClient } = require('@prisma/client')
const { assertSafeToWipe } = require('./prisma/seed-catalog')
const p = new PrismaClient()
;(async () => {
  try { await assertSafeToWipe(p); console.log('SAFE: no order items or listings') }
  catch (e) { console.log('GUARD TRIPPED:', e.message) }
  await p.\$disconnect()
})()"
```

Expected: prints `SAFE: ...` on a clean test DB. The guard is exercised for real on any database holding orders.

- [ ] **Step 7: Tear down and commit**

```bash
cd backend && npm run test:db:down
cd .. && git add scripts/catalog-import
git commit -m "test(catalog): workbook integrity checks and end-to-end seed verification"
```

---

## Task 10: Handoff documentation

**Files:**
- Create: `catalog-data/README.md`

- [ ] **Step 1: Write the README**

Fill every `<N>` with the real number printed by the Report sheet — do not leave placeholders.

```markdown
# Catalog Data

Scraped, cleaned and enriched elevator spare-parts catalog sourced from egylifts.com
on 2026-07-20.

## Contents

- `excel/montra-catalog.xlsx` — Categories, Products, Images, Families, Report
- `media/products/<family-slug>/NN.webp` — images sourced from egylifts
- `media/external/<family-slug>/NN.webp` — externally sourced images
- `raw/` — intermediate pipeline output (gitignored, safe to delete)

Image cells in the workbook hold paths relative to this directory.

## Counts

- Categories: <N>
- Products: <N>
- Families: <N>
- Unique images: <N>
- Products without an image: <N>

## Seeding

```bash
cd backend
npm run prisma:seed:catalog             # upsert
npm run prisma:seed:catalog -- --wipe   # delete-then-seed, guarded + confirmed
```

`--wipe` refuses to run when any `OrderItem` or `SupplierListing` references
existing items.

## Regenerating

```bash
npm run catalog:discover
npm run catalog:fetch      # ~1.5-2h, resumable
npm run catalog:parse
npm run catalog:group
npm run catalog:enrich     # template provider; set GEMINI_API_KEY for AI copy
npm run catalog:media
npm run catalog:emit
```

## Known gaps

- **Prices are reference data.** `scrapedPriceEGP` is a competitor's retail price,
  not a supplier cost. Nothing is written to `SupplierListing`.
- **Image rights.** Images tagged `reuseRisk: high` in the Images sheet are the
  source site's own photography. Filter or replace them before go-live.
- **External images.** Populated only from `raw/external-candidates.json`. If that
  file was absent, no external images were fetched.
- **Product copy is template-generated.** Descriptions and meta are composed
  deterministically from each product's own facts via the Arabic→English domain
  glossary, because the source catalogue ships no usable descriptions. The text is
  real and unique per product but reads as formulaic. Set `GEMINI_API_KEY` and re-run
  `npm run catalog:enrich` to regenerate it as AI-authored prose — no re-scrape needed.
- **SEO columns are unused so far.** `metaTitle`, `metaDescription` and `slug` are
  not yet consumed — `Item` has no such columns and item pages have no
  `generateMetadata`. That is the follow-up project.
```

- [ ] **Step 2: Commit**

```bash
git add catalog-data/README.md
git commit -m "docs(catalog): handoff readme with counts, seeding and known gaps"
```

---

## Self-Review

**Spec coverage:**

| Spec requirement | Task |
| --- | --- |
| Stage 0 discover (sitemap, tree, listings) | 2 |
| Stage 1 fetch (rate-limited, resumable, robots) | 3 |
| Stage 2 parse | 3 |
| Stage 3 family grouping | 4 |
| Stage 4 AI enrichment, AR+EN | 5 |
| Stage 5 media, hash-dedupe, WebP, risk-tag | 6 |
| Stage 6 workbook, 5 sheets | 7 |
| Category + subcategory tree | 2, 7, 8 |
| Prices as reference columns only | 5, 7, 8 |
| Relative image paths | 6, 7 |
| Guarded seeder with `--wipe` | 8 |
| Verify against test MySQL 3307 | 9 |
| No Prisma schema change | all |
| Failures never abort; Report sheet | 2, 3, 5, 6, 7 |

**Known deviation from the spec:** the spec described a single "Fetch" stage. The
implementation splits crawling across Stage 0 (category listings, which is where
category membership and price actually come from — product-page breadcrumbs do
not carry the category) and Stage 1 (product detail pages for brand and stock).
This is a refinement discovered while verifying selectors, not a scope change.

**Placeholder scan:** none. The only `<N>` placeholders are in Task 10's README
template, where Step 1 explicitly requires filling them from the Report sheet.

**Type consistency:** `parsePrice` is defined in `parse-listing.ts` and imported
by `parse-product.ts`. `extractVariantTokens` is defined in `stage3-group.ts` and
imported by `stage4-enrich.ts`. `mediaPathFor` and `classifyOrigin` are exported
from `stage5-media.ts` and consumed only by its own test. `CategoryRow` and
`ProductRow` are exported from `seed-catalog.ts` and imported by its test. Every
stage entry point is `run<Stage>` and is registered in `run.ts`.
