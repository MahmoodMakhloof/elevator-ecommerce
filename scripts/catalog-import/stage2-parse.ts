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
  let skipped = 0
  for (const listing of listings) {
    const cached = cachePathFor(listing.sourceUrl)
    if (!existsSync(cached)) {
      missing++
      continue
    }
    try {
      const parsed = parseProductPage(
        readFileSync(cached, 'utf8'),
        listing,
        imageMap[listing.sourceUrl] ?? null,
      )
      // The sitemap also lists category and manufacturer landing pages. They render
      // with the same chrome but carry no price, model or stock — the only reliable
      // signal that a page is an actual product.
      if (parsed.priceEGP === null && !parsed.modelAr && parsed.stock === null) {
        skipped++
        continue
      }
      products.push(parsed)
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
    `parse complete: ${products.length} products (${missing} uncached, ${skipped} non-product pages), ` +
    `${withBrand} with brand, ${withImage} with image`,
  )
}
