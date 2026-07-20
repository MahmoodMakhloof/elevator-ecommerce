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
