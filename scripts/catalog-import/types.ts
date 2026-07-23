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

/**
 * A product after Stage 7: filtered, re-translated and re-filed against the curated
 * taxonomy. Unlike `EnrichedProduct` it carries a resolved `categorySlug` rather than
 * a crawled OpenCart path, and every text field is final.
 */
export interface CuratedProduct {
  slug: string
  sourceUrl: string
  sourceProductId: string | null
  name: string
  nameAr: string
  description: string
  descriptionAr: string
  brand: string
  brandAr: string
  categorySlug: string
  familySlug: string
  specifications: Record<string, string>
  images: string[]
  metaTitle: string
  metaTitleAr: string
  metaDescription: string
  metaDescriptionAr: string
  keywords: string[]
  priceEGP: number | null
  stock: number | null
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
