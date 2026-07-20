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
