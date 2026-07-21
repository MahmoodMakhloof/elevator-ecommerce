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
  const nameAr = text($('h1.page-title, #content h1, h1').first().text())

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
