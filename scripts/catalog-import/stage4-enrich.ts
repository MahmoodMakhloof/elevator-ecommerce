import { readFileSync } from 'node:fs'
import { PATHS } from './config'
import { selectProvider, type EnrichmentProvider } from './enrich-provider'
import { toEnglishName } from './glossary'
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

/**
 * The source taxonomy has categories named purely by size ("9 مم", "16 مم"). A family
 * spans all of them, so a single majority vote would file every rail under whichever
 * size won — a 9mm rail landing in the 16mm category. When a product has no category
 * of its own, prefer the sibling category whose name carries this product's own
 * measurement.
 */
export const findSizeSiblingCategory = (
  variantValue: string | null,
  familyCategoryPath: string,
  tree: CategoryNode[],
): string | null => {
  if (!variantValue) return null
  const family = tree.find((c) => c.path === familyCategoryPath)
  if (!family?.parentPath) return null
  const siblings = tree.filter((c) => c.parentPath === family.parentPath)
  const match = siblings.find((c) => (c.nameAr.match(/\d+(?:[.,]\d+)?/g) ?? []).includes(variantValue))
  return match ? match.path : null
}

/** Arabic/Latin unit spellings per axis, mirroring AXES in stage3-group.ts. */
const AXIS_UNITS: Record<string, string[]> = {
  mm: ['مم', 'ملم', 'mm'],
  cm: ['سم', 'cm'],
  kg: ['كجم', 'كيلو', 'kg'],
  hp: ['حصان', 'hp'],
  amp: ['أمبير', 'امبير', 'a'],
  volt: ['فولت', 'v'],
  meter: ['متر', 'm'],
}

/**
 * Returns the measurement belonging to `axis`, not merely the first number in the
 * name: "بطارية 12 فولت - 18 أمبير" is an 18-amp battery, not a 12-amp one.
 * Returns null when no number sits next to the axis unit, so callers record a gap
 * rather than guessing.
 */
export const valueForAxis = (nameAr: string, axis: string | null): string | null => {
  if (!axis) return null
  const units = AXIS_UNITS[axis]
  if (!units) return null
  for (const unit of units) {
    const m = nameAr.match(new RegExp(`(\\d+(?:[.,]\\d+)?)\\s*${unit}(?![\\p{L}])`, 'u'))
    if (m) return m[1].replace(',', '.')
  }
  return null
}

export const specializeVariant = (
  product: RawProduct,
  family: Family,
  copy: FamilyCopy,
  tree: CategoryNode[] = [],
): EnrichedProduct => {
  const { tokens } = extractVariantTokens(product.nameAr)
  const variantValue = valueForAxis(product.nameAr, family.variantAxis) ?? (family.variantAxis ? null : tokens[0] ?? null)
  const axis = family.variantAxis ?? 'variant'

  // The Arabic name already carries its measurement (that is where variantValue came
  // from), so only the English name needs a variant suffix.
  const suffixEn = variantValue ? ` ${variantValue}` : ''
  const sizeCategory = findSizeSiblingCategory(variantValue, family.categoryPath, tree)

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

  // Translate the product's OWN Arabic name rather than the family base plus a
  // suffix: the base has had its measurement stripped, which strands the unit word
  // mid-name ("Guide Rail mm Imported 16" instead of "Guide Rail 16 mm Imported").
  const nameEn = toEnglishName(product.nameAr) || `${copy.nameEn}${suffixEn}`.trim()
  const brandEn = product.brandAr ? toEnglishName(product.brandAr) : null

  return {
    ...product,
    // A product's own category always wins. The family's voted category is only a
    // fallback for the products that arrived without one — overriding unconditionally
    // would file a 9mm rail under the 16mm category just because siblings outvoted it.
    categoryPath: product.categoryPath || sizeCategory || family.categoryPath,
    familySlug: family.familySlug,
    nameEn,
    descriptionAr,
    descriptionEn,
    metaTitle: buildMetaTitle(nameEn, brandEn),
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
  // Size categories are named by measurement alone ("16 مم"), which reads as
  // "part of the 16 category" in the generated copy. Qualify them with the parent.
  const nameByPath = new Map(tree.map((c) => [c.path, c.nameAr]))
  const categoryName = new Map(
    tree.map((c) => {
      const own = c.nameAr.trim()
      const parent = c.parentPath ? (nameByPath.get(c.parentPath) ?? '').trim() : ''
      const isMeasurementOnly = /^[\d.,\s]*(مم|ملم|سم|متر|كجم|حصان)?$/.test(own)
      return [c.path, isMeasurementOnly && parent ? `${parent} ${own}`.trim() : own]
    }),
  )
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

    for (const member of members) out.push(specializeVariant(member, family, copy, tree))
    if (n % 25 === 0) {
      writeJsonl(PATHS.enriched, out)
      console.log(`  ${n}/${families.length} families, ${out.length} products enriched`)
    }
  }

  writeJsonl(PATHS.enriched, out)
  console.log(`enrich complete: ${out.length} products from ${families.length} families`)
}
