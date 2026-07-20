import { mkdirSync, writeFileSync } from 'node:fs'
import { CRAWL, PATHS } from './config'
import { assertCrawlAllowed, fetchText } from './http'
import { appendJsonl, writeJsonl } from './jsonl'
import { slugFromProductUrl } from './slug'
import {
  categorySlugFor, parseCategoryPage, parseCategoryTree,
  parseSitemapImages, parseSitemapProductUrls,
} from './parse-listing'
import type { CategoryNode, ListingRecord } from './types'

const categoryUrl = (path: string, page: number): string =>
  `${CRAWL.origin}/index.php?route=product/category&path=${path}&limit=100&page=${page}`

/**
 * Folds a duplicate sighting of the same product into the record we already hold,
 * filling gaps only. A product first seen via the sitemap has no category, name or
 * price; a later category-page sighting supplies them.
 */
const mergeListing = (into: ListingRecord, from: ListingRecord): void => {
  if (!into.categoryPath && from.categoryPath) into.categoryPath = from.categoryPath
  if (!into.nameAr && from.nameAr) into.nameAr = from.nameAr
  if (!into.modelAr && from.modelAr) into.modelAr = from.modelAr
  if (!into.shortDescAr && from.shortDescAr) into.shortDescAr = from.shortDescAr
  if (into.priceEGP === null && from.priceEGP !== null) into.priceEGP = from.priceEGP
  if (!into.listImageUrl && from.listImageUrl) into.listImageUrl = from.listImageUrl
  if (!into.sourceProductId && from.sourceProductId) into.sourceProductId = from.sourceProductId
}

export const runDiscover = async (): Promise<void> => {
  await assertCrawlAllowed()
  mkdirSync(PATHS.raw, { recursive: true })

  // 1. Sitemap -> product image map
  const sitemap = await fetchText(`${CRAWL.origin}/sitemap.xml`)
  const imageMap = parseSitemapImages(sitemap)
  writeFileSync(PATHS.sitemapImages, JSON.stringify(imageMap, null, 2), 'utf8')
  console.log(`sitemap: ${Object.keys(imageMap).length} product images`)

  // 2. Category tree, seeded from sitemap.xml then enriched with names.
  //    (The brief's "شراء المنتجات" shop page 404s on the live site — it's now
  //    only used as alt-text for a homepage image, not a real route. The
  //    homepage nav menu is not a substitute either: several of its submenu
  //    links use a bare leaf id as `path` instead of the full ancestry chain
  //    (e.g. path=225 instead of path=223_224_225), which would corrupt the
  //    tree with duplicate/mis-leveled nodes. sitemap.xml alone gives the
  //    correct, fully-qualified paths and matches the expected ~46 categories.)
  const tree: CategoryNode[] = parseCategoryTree(sitemap)
  console.log(`discovered ${tree.length} categories`)

  // 3. Crawl every category, paginating until a page yields no products.
  //    Deepest categories first, so a product listed in both a parent and its child
  //    is assigned to the most specific category rather than the generic parent.
  // Keyed by SLUG, not URL: the same product is listed under several URL forms
  // (bare, category-prefixed, manufacturer-filtered). Slug is the canonical identity,
  // so later sightings merge into the first rather than creating duplicate products.
  const bySlug = new Map<string, ListingRecord>()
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
        const slug = slugFromProductUrl(p.sourceUrl)
        const prior = bySlug.get(slug)
        if (prior) {
          mergeListing(prior, p)
          continue
        }
        bySlug.set(slug, p)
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
    const slug = slugFromProductUrl(url)
    if (bySlug.has(slug)) continue
    bySlug.set(slug, {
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
  const listings = [...bySlug.values()]
  writeJsonl(PATHS.listings, listings)
  const categorised = listings.filter((l) => l.categoryPath).length
  console.log(
    `discover complete: ${tree.length} categories, ${listings.length} unique products ` +
    `(${categorised} categorised, ${listings.length - categorised} pending inheritance)`,
  )
}
