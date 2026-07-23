/**
 * Stage 7 — curate.
 *
 * Turns the crawled corpus into the catalogue that actually ships:
 *   1. drops non-parts (services, rentals, site tools) via `exclude.ts`
 *   2. re-translates every name through `lexicon.ts` instead of the romanising
 *      glossary, and fails if any Arabic token is unaccounted for
 *   3. re-files every product into the curated taxonomy in `taxonomy.ts`, so nothing
 *      is left uncategorised
 *   4. regenerates bilingual copy and SEO metadata from the cleaned name, brand and
 *      category, replacing the Stage-4 copy that embedded romanised nonsense
 *
 * Output is `products.curated.jsonl` + `categories.curated.json`, which Stage 6 emits.
 */
import { writeFileSync } from 'node:fs'
import { PATHS } from './config'
import { exclusionFor } from './exclude'
import { toEnglish } from './lexicon'
import { readJsonl, writeJsonl } from './jsonl'
import { classify, isLeafSlug, TAXONOMY } from './taxonomy'
import type { CuratedProduct, EnrichedProduct } from './types'

/** Trade names, resolved whole — a brand is a proper noun, never vocabulary. */
const brandToEnglish = (brandAr: string | null): string => {
  if (!brandAr?.trim()) return ''
  const { english } = toEnglish(brandAr)
  return english
}

const LEAF_BY_SLUG = new Map(TAXONOMY.map((n) => [n.slug, n]))

/**
 * Head-noun repairs that need the product's category to be unambiguous. "زهر 37 سم"
 * is literally "cast iron 37 cm"; only its placement tells you it is a counterweight
 * filler block.
 */
const refineName = (english: string, leafSlug: string): string => {
  if (leafSlug === 'counterweight-parts' && english.startsWith('Cast Iron')) {
    return english.replace(/^Cast Iron/, 'Cast Iron Counterweight Filler')
  }
  // A bare "Door" head is uninformative on a landing-door listing. Skipped when the
  // source already says so, which would otherwise read "Semi-Automatic Landing Door
  // Al Dar — Semi-Automatic, …".
  if (leafSlug === 'semi-automatic-doors' && /^Door\b/.test(english) && !/Semi-Automatic/.test(english)) {
    return english.replace(/^Door\b/, 'Semi-Automatic Landing Door')
  }
  return english
}

export const truncate = (input: string, max: number): string => {
  const clean = input.replace(/\s+/g, ' ').trim()
  if (clean.length <= max) return clean
  const cut = clean.slice(0, max)
  const boundary = cut.lastIndexOf(' ')
  return (boundary > max * 0.6 ? cut.slice(0, boundary) : cut).trim()
}

const describeEn = (name: string, brand: string, category: string): string => {
  const origin = brand ? ` supplied by ${brand}` : ''
  return (
    `${name}${origin}, listed under ${category} in the Montra elevator spare-parts catalogue. ` +
    'Supplied new and ready to install, to the specifications standard in the Egyptian market, ' +
    'for both new installations and maintenance work. ' +
    'Contact the sales team to confirm compatibility with a specific elevator model before ordering.'
  )
}

const describeAr = (nameAr: string, brandAr: string, categoryAr: string): string => {
  const origin = brandAr ? ` من إنتاج ${brandAr}` : ''
  return (
    `${nameAr}${origin}، ضمن قسم ${categoryAr} في كتالوج مونترا لقطع غيار المصاعد. ` +
    'يُورَّد جديدًا وجاهزًا للتركيب وفق المواصفات المتعارف عليها في السوق المصري، ' +
    'ويصلح لأعمال التركيب الجديدة وأعمال الصيانة. ' +
    'للاستفسار عن التوافق مع موديل مصعد بعينه يرجى التواصل مع فريق المبيعات قبل الطلب.'
  )
}

/**
 * Rebuilds the spec map in English. Stage 4 stored the Arabic name under `model` and
 * the Arabic brand under `brand`, which would surface Arabic script on the English
 * product page; measurement keys (mm, hp, kg…) are already language-neutral and are
 * carried through unchanged.
 */
export const curateSpecifications = (
  source: Record<string, string>, name: string, brand: string,
): Record<string, string> => {
  const out: Record<string, string> = {}
  for (const [key, value] of Object.entries(source)) {
    if (key === 'model' || key === 'brand') continue
    if (!value?.trim()) continue
    out[key] = value
  }
  if (brand) out.brand = brand
  out.model = name
  return out
}

/**
 * Order-insensitive identity for a rendered name. The source lists the same product
 * with its qualifiers in different orders ("باب سيلكم 70 سم داخلي شمال" vs
 * "باب سيلكم داخلى 70 سم شمال"), which renders as two names built from the same words.
 * Sorting the words makes those one product. Two genuinely different parts always
 * differ by at least one word or measurement, so they keep distinct keys.
 */
export const identityKey = (name: string): string =>
  name
    .toLowerCase()
    .split(/[^a-z0-9.]+/)
    .filter((w) => w.length > 0)
    .sort()
    .join(' ')

export interface CurationReport {
  sourceRows: number
  excluded: Record<string, number>
  duplicatesCollapsed: number
  emitted: number
  perCategory: Record<string, number>
  unresolvedTokens: Record<string, number>
  unclassified: string[]
}

export const curate = (
  products: EnrichedProduct[],
): { curated: CuratedProduct[]; report: CurationReport } => {
  const excluded: Record<string, number> = {}
  const unresolvedTokens: Record<string, number> = {}
  const unclassified: string[] = []
  const perCategory: Record<string, number> = {}

  // Keyed on the shopper-visible identity — English name plus category — rather than
  // the Arabic string. The source lists the same product under several SEO slugs, and
  // often with the words reordered ("باب سيلكم 70 سم داخلي شمال" vs "باب سيلكم داخلى
  // 70 سم شمال"), which an Arabic-keyed collapse misses. Two rows that render to one
  // name in one category are one product to a buyer, and the seeder keys on exactly
  // that pair, so anything else would only produce "… (2)" suffixed twins.
  const byIdentity = new Map<string, CuratedProduct>()
  let duplicatesCollapsed = 0

  for (const p of products) {
    const exclusion = exclusionFor(p.nameAr)
    if (exclusion.excluded) {
      excluded[exclusion.reason as string] = (excluded[exclusion.reason as string] ?? 0) + 1
      continue
    }

    const leafSlug = classify(p.nameAr)
    if (!leafSlug || !isLeafSlug(leafSlug)) {
      unclassified.push(p.nameAr)
      continue
    }
    const leaf = LEAF_BY_SLUG.get(leafSlug)
    if (!leaf) {
      unclassified.push(p.nameAr)
      continue
    }

    const translated = toEnglish(p.nameAr)
    for (const token of translated.unresolved) {
      unresolvedTokens[token] = (unresolvedTokens[token] ?? 0) + 1
    }
    const name = refineName(translated.english, leafSlug)
    const brand = brandToEnglish(p.brandAr)
    const brandAr = p.brandAr?.trim() ?? ''

    const description = describeEn(name, brand, leaf.name)
    const descriptionAr = describeAr(p.nameAr, brandAr, leaf.nameAr)

    const curated: CuratedProduct = {
      slug: p.slug,
      sourceUrl: p.sourceUrl,
      sourceProductId: p.sourceProductId,
      name,
      nameAr: p.nameAr,
      description,
      descriptionAr,
      brand,
      brandAr,
      categorySlug: leafSlug,
      familySlug: p.familySlug,
      specifications: curateSpecifications(p.specifications, name, brand),
      images: p.images,
      metaTitle: truncate(brand ? `${name} | ${brand}` : name, 60),
      metaTitleAr: truncate(brandAr ? `${p.nameAr} | ${brandAr}` : p.nameAr, 60),
      metaDescription: truncate(description, 155),
      metaDescriptionAr: truncate(descriptionAr, 155),
      keywords: [
        name, p.nameAr, leaf.name, leaf.nameAr,
        ...(brand ? [brand] : []), ...(brandAr ? [brandAr] : []),
        'elevator spare parts', 'قطع غيار مصاعد',
      ],
      priceEGP: p.priceEGP,
      stock: p.stock,
    }

    const identity = `${identityKey(name)}||${leafSlug}`
    const prior = byIdentity.get(identity)
    if (!prior) {
      byIdentity.set(identity, curated)
      continue
    }
    duplicatesCollapsed++
    // Keep the richer of the two: an image beats no image.
    if (prior.images.length === 0 && curated.images.length > 0) byIdentity.set(identity, curated)
  }

  const result = [...byIdentity.values()]
  for (const c of result) perCategory[c.categorySlug] = (perCategory[c.categorySlug] ?? 0) + 1

  return {
    curated: result,
    report: {
      sourceRows: products.length,
      excluded,
      duplicatesCollapsed,
      emitted: result.length,
      perCategory,
      unresolvedTokens,
      unclassified,
    },
  }
}

export const runCurate = async (): Promise<void> => {
  const products = readJsonl<EnrichedProduct>(PATHS.enriched)
  const { curated, report } = curate(products)

  const unresolvedCount = Object.keys(report.unresolvedTokens).length
  if (unresolvedCount > 0 || report.unclassified.length > 0) {
    console.error(`curation failed: ${unresolvedCount} untranslated token(s), ${report.unclassified.length} unclassified product(s)`)
    for (const [token, n] of Object.entries(report.unresolvedTokens).slice(0, 20)) {
      console.error(`  untranslated: ${token} (x${n})`)
    }
    for (const name of report.unclassified.slice(0, 20)) console.error(`  unclassified: ${name}`)
    throw new Error('aborting: add lexicon or taxonomy rules before emitting')
  }

  writeJsonl(PATHS.curated, curated)
  writeFileSync(PATHS.curatedCategories, `${JSON.stringify(TAXONOMY, null, 2)}\n`)
  writeFileSync(PATHS.curationReport, `${JSON.stringify(report, null, 2)}\n`)

  const totalExcluded = Object.values(report.excluded).reduce((a, b) => a + b, 0)
  console.log(`curate complete: ${report.emitted} products in ${Object.keys(report.perCategory).length} categories`)
  console.log(`  source rows: ${report.sourceRows}`)
  console.log(`  excluded: ${totalExcluded}`)
  for (const [reason, n] of Object.entries(report.excluded)) console.log(`    - ${reason}: ${n}`)
  console.log(`  duplicates collapsed: ${report.duplicatesCollapsed}`)
}
