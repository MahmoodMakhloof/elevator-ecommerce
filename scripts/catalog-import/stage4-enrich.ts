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

    for (const member of members) out.push(specializeVariant(member, family, copy))
    if (n % 25 === 0) {
      writeJsonl(PATHS.enriched, out)
      console.log(`  ${n}/${families.length} families, ${out.length} products enriched`)
    }
  }

  writeJsonl(PATHS.enriched, out)
  console.log(`enrich complete: ${out.length} products from ${families.length} families`)
}
