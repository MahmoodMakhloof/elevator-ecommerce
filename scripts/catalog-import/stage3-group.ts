import { PATHS } from './config'
import { readJsonl, writeJsonl } from './jsonl'
import { slugify } from './slug'
import type { Family, RawProduct } from './types'

const NUMBER = /\d+(?:[.,]\d+)?/g
// Non-global twin of NUMBER for existence checks. `.test()` on a `g`-flagged
// regex mutates `lastIndex` across calls, so reusing NUMBER with `.test()` in a
// loop (as detectVariantAxis's fallback does) gives intermittent wrong answers
// depending on call order. A non-global regex has no lastIndex state to leak.
const HAS_NUMBER = /\d+(?:[.,]\d+)?/

/** Splits a name into its non-numeric base and the numeric tokens that vary between siblings. */
export const extractVariantTokens = (nameAr: string): { base: string; tokens: string[] } => {
  const tokens = (nameAr.match(NUMBER) ?? []).map((t) => t.replace(',', '.'))
  const base = nameAr.replace(NUMBER, ' ').replace(/\s+/g, ' ').trim()
  return { base, tokens }
}

// `\b` is defined in terms of ASCII `\w` ([A-Za-z0-9_]), so it never matches
// adjacent to Arabic letters — `\bمم\b` cannot match "مم" anywhere, in any string.
// Unicode-aware lookaround boundaries (\p{L}/\p{N}, with the `u` flag) are used
// instead so both the Arabic and Latin variants of each unit are detected.
const AXES: Array<{ axis: string; re: RegExp }> = [
  { axis: 'mm', re: /(?<![\p{L}\p{N}])(مم|ملم|mm)(?![\p{L}\p{N}])/iu },
  { axis: 'kg', re: /(?<![\p{L}\p{N}])(كجم|كيلو|kg)(?![\p{L}\p{N}])/iu },
  { axis: 'amp', re: /(?<![\p{L}\p{N}])(أمبير|امبير|a)(?![\p{L}\p{N}])/iu },
  { axis: 'hp', re: /(?<![\p{L}\p{N}])(حصان|hp)(?![\p{L}\p{N}])/iu },
  { axis: 'volt', re: /(?<![\p{L}\p{N}])(فولت|v)(?![\p{L}\p{N}])/iu },
  { axis: 'meter', re: /(?<![\p{L}\p{N}])(متر|m)(?![\p{L}\p{N}])/iu },
]

export const detectVariantAxis = (names: string[]): string | null => {
  if (names.length < 2) return null
  const joined = names.join(' ')
  for (const { axis, re } of AXES) if (re.test(joined)) return axis
  return names.some((n) => HAS_NUMBER.test(n)) ? 'variant' : null
}

export const UNCATEGORIZED = 'uncategorized'

/**
 * Most of the catalogue reaches us with no category (products in no browsable
 * category). A family's categorised members vote to supply the category for its
 * uncategorised siblings; families with no categorised member at all fall back to
 * UNCATEGORIZED rather than being dropped.
 */
export const resolveFamilyCategory = (members: RawProduct[]): string => {
  const votes = new Map<string, number>()
  for (const m of members) {
    if (!m.categoryPath) continue
    votes.set(m.categoryPath, (votes.get(m.categoryPath) ?? 0) + 1)
  }
  if (votes.size === 0) return UNCATEGORIZED
  return [...votes.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0]
}

/**
 * Families key on (brand, numeric-stripped name) — deliberately NOT on category, so an
 * uncategorised product still groups with its categorised siblings and can inherit
 * their category. Products whose names differ only by measurements collapse together;
 * everything else stays a singleton family.
 */
export const groupIntoFamilies = (products: RawProduct[]): Family[] => {
  const buckets = new Map<string, RawProduct[]>()
  for (const p of products) {
    const { base } = extractVariantTokens(p.nameAr)
    // An all-numeric name strips to an empty base; keying on that would merge unrelated
    // products (part numbers "123" and "456") into one family under one description.
    // Fall back to the raw name so they stay distinct.
    const key = `${p.brandAr ?? '-'}||${base || p.nameAr}`
    const bucket = buckets.get(key)
    if (bucket) bucket.push(p)
    else buckets.set(key, [p])
  }

  const used = new Set<string>()
  const families: Family[] = []
  for (const members of buckets.values()) {
    const { base } = extractVariantTokens(members[0].nameAr)
    let familySlug = slugify(members[0].slug.replace(NUMBER, '')) || slugify(members[0].slug)
    if (!familySlug) familySlug = `family-${families.length + 1}`
    let unique = familySlug
    let n = 2
    while (used.has(unique)) unique = `${familySlug}-${n++}`
    used.add(unique)

    families.push({
      familySlug: unique,
      baseNameAr: base || members[0].nameAr,
      brandAr: members[0].brandAr,
      categoryPath: resolveFamilyCategory(members),
      variantAxis: detectVariantAxis(members.map((m) => m.nameAr)),
      memberSlugs: members.map((m) => m.slug),
    })
  }
  return families
}

export const runGroup = async (): Promise<void> => {
  const products = readJsonl<RawProduct>(PATHS.productsRaw)
  const families = groupIntoFamilies(products)
  writeJsonl(PATHS.families, families)
  const multi = families.filter((f) => f.memberSlugs.length > 1).length
  console.log(
    `group complete: ${products.length} products -> ${families.length} families ` +
    `(${multi} multi-variant, ${families.length - multi} singletons)`,
  )
}
