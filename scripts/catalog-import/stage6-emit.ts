import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import * as XLSX from 'xlsx'
import { PATHS } from './config'
import { toEnglishName } from './glossary'
import { readJsonl } from './jsonl'
import { slugify } from './slug'
import type { TaxonomyNode } from './taxonomy'
import type { CategoryNode, CuratedProduct, EnrichedProduct, Failure, Family, ImageRecord } from './types'

/**
 * Category slugs become URLs, so they must be readable English — Stage 0's raw slug is
 * usually the `category-223_224` fallback (Arabic slugifies to nothing) or a bare
 * number like `16` for "16 مم". Regenerate from the glossary here, disambiguating
 * children with their parent's name so sibling size categories don't collide.
 */
/**
 * The crawl only records categories that appear as links, so an intermediate ancestor
 * ("223") can be missing while its child ("223_224") is present. Without the ancestor
 * the child's parent lookup fails and it silently becomes a root — 20 roots instead of
 * the source's 7. Synthesize any referenced-but-absent ancestor.
 */
export const withSynthesizedAncestors = (tree: CategoryNode[]): CategoryNode[] => {
  const byPath = new Map(tree.map((c) => [c.path, c]))
  for (const c of tree) {
    const segments = c.path.split('_')
    for (let i = 1; i < segments.length; i++) {
      const path = segments.slice(0, i).join('_')
      if (byPath.has(path)) continue
      byPath.set(path, {
        path,
        id: segments[i - 1],
        parentPath: i > 1 ? segments.slice(0, i - 1).join('_') : null,
        level: i,
        nameAr: '',
        slug: '',
        order: 900 + byPath.size,
      })
    }
  }
  return [...byPath.values()].sort((a, b) => a.level - b.level || a.path.localeCompare(b.path))
}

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

/**
 * Category sheet for the curated taxonomy. Unlike `buildCategoryRows` there is no slug
 * derivation to do — the taxonomy is hand-authored with final English slugs and
 * bilingual names, and every product already references one of them, so there is no
 * "uncategorized" row to add.
 */
export const buildCuratedCategoryRows = (tree: TaxonomyNode[]) =>
  tree.map((c) => ({
    slug: c.slug,
    name: c.name,
    nameAr: c.nameAr,
    description: '',
    descriptionAr: '',
    parentSlug: c.parentSlug,
    level: c.parentSlug ? 2 : 1,
    order: c.order,
    image: '',
    sourcePath: c.slug,
  }))

/** Product sheet for curated rows. Duplicates were already collapsed by Stage 7. */
export const buildCuratedProductRows = (products: CuratedProduct[]) =>
  disambiguateNames(products.map((p) => ({
    slug: p.slug,
    sku: p.sourceProductId ?? '',
    sourceUrl: p.sourceUrl,
    sourceProductId: p.sourceProductId ?? '',
    name: p.name,
    nameAr: p.nameAr,
    description: p.description,
    descriptionAr: p.descriptionAr,
    brand: p.brand,
    categorySlug: p.categorySlug,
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
  })))

/**
 * The source lists some products at several SEO slugs ("rail-guide-16-mm-italian-marazzi",
 * "rail-guide16-mm-italian-marazzi", "Elite/rail-guide16-mm-italian-marazzi") with
 * identical name, model and price. Those are one product. Collapse them HERE so the
 * workbook count is honest, rather than letting the seeder silently overwrite rows.
 */
const dropDuplicateProducts = (products: EnrichedProduct[]): EnrichedProduct[] => {
  const seen = new Map<string, EnrichedProduct>()
  for (const p of products) {
    const key = `${p.nameAr}||${p.modelAr ?? ''}||${p.priceEGP ?? ''}`
    const prior = seen.get(key)
    // Prefer the richer record: a real category and an image beat neither.
    if (!prior) seen.set(key, p)
    else if (prior.categoryPath === 'uncategorized' && p.categoryPath !== 'uncategorized') seen.set(key, p)
    else if (prior.images.length === 0 && p.images.length > 0) seen.set(key, p)
  }
  return [...seen.values()]
}

/**
 * `Item` has no slug column, so the seeder's natural key is (name, categoryId).
 * Distinct Arabic products can translate to the same English name, which would make
 * the seeder overwrite one with the other. Suffix the later ones so every product
 * survives the seed.
 */
const disambiguateNames = <T extends { name: string; categorySlug: string; sku: string }>(
  rows: T[],
): T[] => {
  // Keyed case-insensitively: MySQL's utf8mb4_unicode_ci collation treats names
  // differing only in case as equal, so a case-sensitive check here would still let
  // the seeder merge two rows.
  const used = new Set<string>()
  const key = (name: string, category: string) => `${name.toLowerCase()}||${category}`
  return rows.map((r) => {
    let name = r.name
    let n = 2
    while (used.has(key(name, r.categorySlug))) name = `${r.name} (${n++})`
    used.add(key(name, r.categorySlug))
    return name === r.name ? r : { ...r, name }
  })
}

export const buildProductRows = (products: EnrichedProduct[], tree: CategoryNode[]) => {
  const slugByPath = buildCategorySlugs(tree)
  return disambiguateNames(dropDuplicateProducts(products).map((p) => ({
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
  })))
}

export const buildReportRows = (
  tree: CategoryNode[], products: EnrichedProduct[],
  images: ImageRecord[], families: Family[], failures: Failure[],
  emittedProducts = products.length,
) => {
  const byStage = failures.reduce<Record<string, number>>((acc, f) => {
    acc[f.stage] = (acc[f.stage] ?? 0) + 1
    return acc
  }, {})
  return [
    { metric: 'categories', value: tree.length },
    { metric: 'products', value: emittedProducts },
    { metric: 'source rows before duplicate collapse', value: products.length },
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

/**
 * Report rows for a curated run. The Stage-4 metrics (uncategorised count, missing
 * price) no longer apply — curation guarantees both — so the useful numbers are what
 * was dropped and how the catalogue is distributed.
 */
export const buildCuratedReportRows = (
  tree: TaxonomyNode[], products: CuratedProduct[],
  images: ImageRecord[], families: Family[], failures: Failure[],
) => {
  const byStage = failures.reduce<Record<string, number>>((acc, f) => {
    acc[f.stage] = (acc[f.stage] ?? 0) + 1
    return acc
  }, {})
  const perCategory = products.reduce<Record<string, number>>((acc, p) => {
    acc[p.categorySlug] = (acc[p.categorySlug] ?? 0) + 1
    return acc
  }, {})
  return [
    { metric: 'categories', value: tree.length },
    { metric: 'root categories', value: tree.filter((c) => !c.parentSlug).length },
    { metric: 'products', value: products.length },
    { metric: 'families', value: families.length },
    { metric: 'unique images', value: images.length },
    { metric: 'products without image', value: products.filter((p) => p.images.length === 0).length },
    { metric: 'products without brand', value: products.filter((p) => !p.brand).length },
    { metric: 'products uncategorized', value: products.filter((p) => !p.categorySlug).length },
    { metric: 'images high reuse risk', value: images.filter((i) => i.reuseRisk === 'high').length },
    ...Object.entries(byStage).map(([stage, value]) => ({ metric: `failures: ${stage}`, value })),
    ...tree
      .filter((c) => c.parentSlug || perCategory[c.slug])
      .map((c) => ({ metric: `category: ${c.slug}`, value: perCategory[c.slug] ?? 0 })),
  ]
}

export const runEmit = async (): Promise<void> => {
  if (!existsSync(PATHS.curated)) {
    throw new Error(`curated products not found at ${PATHS.curated} — run "npm run catalog:curate" first`)
  }
  const tree = JSON.parse(readFileSync(PATHS.curatedCategories, 'utf8')) as TaxonomyNode[]
  const products = readJsonl<CuratedProduct>(PATHS.curated)
  const images = readJsonl<ImageRecord>(PATHS.images)
  const families = readJsonl<Family>(PATHS.families)
  const failures = readJsonl<Failure>(PATHS.failures)

  const book = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(buildCuratedCategoryRows(tree)), 'Categories')
  const productRows = buildCuratedProductRows(products)
  XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(productRows), 'Products')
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
  const reportRows = buildCuratedReportRows(tree, products, images, families, failures)
  XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(reportRows), 'Report')

  mkdirSync(PATHS.excel, { recursive: true })
  XLSX.writeFile(book, PATHS.workbook)
  console.log(`emit complete: ${PATHS.workbook}`)
  for (const row of reportRows) console.log(`  ${row.metric}: ${row.value}`)
}
