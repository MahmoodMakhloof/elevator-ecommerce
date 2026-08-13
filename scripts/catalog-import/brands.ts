/**
 * Brand import — the manufacturer index, turned into seedable brand rows.
 *
 * The source lists every manufacturer it stocks, each with a name and a logo. The
 * same page is where the per-product manufacturer field (captured as `brandAr` by the
 * group stage) draws its values, which is what lets the backfill join `items.brand` to
 * `brands.name` by equality instead of by similarity: the English strings already in
 * the database were produced by `toEnglish` from these very names.
 *
 * That equality is only as good as the lexicon, so every rule here is fail-loud: an
 * unknown Arabic name aborts the run rather than being transliterated into a name that
 * would silently fail to match anything.
 */
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import sharp from 'sharp'
import { CRAWL, PATHS } from './config'
import { fetchBinary, fetchText } from './http'
import { toEnglish } from './lexicon'
import { slugify } from './slug'

export const MANUFACTURER_INDEX_URL = `${CRAWL.origin}/index.php?route=product/manufacturer`

/**
 * Rows on the index that are not manufacturers. Each is matched by exact display name
 * and carries its reason, so the blocklist is auditable rather than hidden — and so a
 * name disappearing from the source surfaces as a failure instead of silently
 * readmitting a row we deliberately dropped.
 */
export const EXCLUSIONS: Record<string, string> = {
  'lifts,elevators,elevator,prices': 'SEO keyword row, not a manufacturer',
  'Elmi - Call Button - China - Circle': 'product variant, not a manufacturer',
  'Elmi - Call Button - China - Square': 'product variant, not a manufacturer',
  'مصاعد مصر - Egylifts': 'the source site itself — a competitor, not a brand we list',
}

/**
 * Arabic trade names the lexicon renders wrongly. It resolves these two by dropping
 * most of the name (and, for the first, colliding with a different real brand), so
 * they are curated by hand. Both have no products today; they are here so the import
 * stays correct if that changes.
 */
const NAME_OVERRIDES: Record<string, string> = {
  'الصفا الهندسية لماكينات اللحام': 'El Safa Engineering for Welding Machines',
  'النور لتصنيع الكبائن': 'El Nour Cabin Manufacturing',
}

/**
 * A brand the source does not list but the database already references. `falcon`
 * (lowercase) was typed by hand into one item; the backfill folds case, so a `Falcon`
 * row gives it something to link to.
 */
const EXTRA_BRANDS: CuratedBrand[] = [
  { name: 'Falcon', nameAr: null, slug: 'falcon', logoUrl: null },
]

export interface RawBrand {
  nameRaw: string
  logoUrl: string
}

export interface CuratedBrand {
  name: string
  nameAr: string | null
  slug: string
  logoUrl: string | null
}

export interface SeedBrand extends Omit<CuratedBrand, 'logoUrl'> {
  /** Repo-relative media path, or null when no logo could be stored. */
  logo: string | null
}

const hasArabic = (input: string): boolean => /[؀-ۿ]/.test(input)

const CARD = /<a href="[^"]*" class="image-card"><img src="([^"]+)"[^>]*\/?><span>([\s\S]*?)<\/span><\/a>/g

/** Reads the manufacturer cards out of the index page. */
export const parseManufacturerPage = (html: string): RawBrand[] => {
  const out: RawBrand[] = []
  for (const m of html.matchAll(CARD)) {
    const nameRaw = m[2].replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').trim()
    if (nameRaw.length > 0) out.push({ nameRaw, logoUrl: m[1].replace(/&amp;/g, '&') })
  }
  if (out.length === 0) {
    throw new Error(`no manufacturer cards found — the source markup has changed: ${MANUFACTURER_INDEX_URL}`)
  }
  return out
}

/**
 * Rewrites a thumbnail URL to the full-resolution original, which is the same path
 * without the `cache` segment and without the `-WxH[wh]` suffix. Originals run ~10x
 * the byte size of the 100x100 crop the page links.
 */
export const originalLogoUrl = (cachedUrl: string): string =>
  cachedUrl.replace('/image/cache/', '/image/').replace(/-\d+x\d+[a-z]?(\.[a-zA-Z0-9]+)$/, '$1')

/** Resolves a display name to the English name we store and the Arabic original. */
export const resolveBrandName = (nameRaw: string): { name: string; nameAr: string | null } => {
  if (!hasArabic(nameRaw)) return { name: nameRaw, nameAr: null }

  const override = NAME_OVERRIDES[nameRaw]
  if (override) return { name: override, nameAr: nameRaw }

  const { english, unresolved } = toEnglish(nameRaw)
  if (english.trim().length === 0 || unresolved.length > 0) {
    throw new Error(
      `no english rendering for brand "${nameRaw}"` +
      (unresolved.length > 0 ? ` — unresolved: ${unresolved.join(', ')}` : ' — lexicon produced nothing') +
      '. Add it to BRAND_NAMES in lexicon.ts, or to NAME_OVERRIDES in brands.ts. Never transliterate blind.',
    )
  }
  return { name: english.trim(), nameAr: nameRaw }
}

/**
 * Applies the exclusion list, resolves names, and assigns slugs.
 *
 * `requireExclusions` is only turned off by tests that pass a hand-built list; a real
 * run must fail when the blocklist has gone stale.
 */
export const curateBrands = (
  raw: RawBrand[],
  opts: { requireExclusions?: boolean } = {},
): CuratedBrand[] => {
  const requireExclusions = opts.requireExclusions ?? true
  const present = new Set(raw.map((b) => b.nameRaw))

  if (requireExclusions) {
    const stale = Object.keys(EXCLUSIONS).filter((name) => !present.has(name))
    if (stale.length > 0) {
      throw new Error(
        `exclusion list is stale — these names are no longer on the page: ${stale.join(', ')}. ` +
        'Confirm they are gone for good before removing them from EXCLUSIONS.',
      )
    }
  }

  const bySlug = new Map<string, CuratedBrand>()
  for (const b of raw) {
    if (EXCLUSIONS[b.nameRaw]) continue
    const { name, nameAr } = resolveBrandName(b.nameRaw)
    const slug = slugify(name)
    if (slug.length === 0) throw new Error(`brand "${name}" slugifies to nothing`)
    const clash = bySlug.get(slug)
    if (clash) throw new Error(`slug collision on "${slug}": "${clash.name}" and "${name}"`)
    bySlug.set(slug, { name, nameAr, slug, logoUrl: originalLogoUrl(b.logoUrl) })
  }
  return [...bySlug.values()]
}

/** Repo-relative media path for a brand logo, content-addressed like product media. */
export const brandMediaPathFor = (slug: string, sha256: string): string =>
  `media/brands/${slug}/${sha256.slice(0, 12)}.webp`

/**
 * Downloads and stores one logo, preferring the full-resolution original and falling
 * back to the thumbnail the page links. Returns null rather than throwing: a brand
 * without a logo is still a usable brand, and the caller reports the gap.
 */
export const storeLogo = async (
  brand: CuratedBrand,
  fallbackUrl: string | null,
): Promise<string | null> => {
  const candidates = [brand.logoUrl, fallbackUrl].filter((u): u is string => Boolean(u))
  for (const url of candidates) {
    try {
      const buf = await fetchBinary(url)
      const sha256 = createHash('sha256').update(buf).digest('hex')
      const relPath = brandMediaPathFor(brand.slug, sha256)
      const absPath = resolve(PATHS.data, relPath)
      if (existsSync(absPath)) return relPath
      mkdirSync(dirname(absPath), { recursive: true })
      await sharp(buf).webp({ quality: 82 }).toFile(absPath)
      return relPath
    } catch {
      // Try the next candidate; a total failure is reported by the caller.
    }
  }
  return null
}

export const importBrands = async (): Promise<SeedBrand[]> => {
  const html = await fetchText(MANUFACTURER_INDEX_URL)
  const raw = parseManufacturerPage(html)
  const curated = curateBrands(raw)
  const thumbBySlug = new Map(
    raw.filter((b) => !EXCLUSIONS[b.nameRaw])
      .map((b) => [slugify(resolveBrandName(b.nameRaw).name), b.logoUrl] as const),
  )

  console.log(`parsed ${raw.length} cards, kept ${curated.length} after exclusions`)

  const seeds: SeedBrand[] = []
  for (const brand of curated) {
    const logo = await storeLogo(brand, thumbBySlug.get(brand.slug) ?? null)
    if (!logo) console.warn(`  no logo stored for ${brand.name}`)
    seeds.push({ name: brand.name, nameAr: brand.nameAr, slug: brand.slug, logo })
  }
  for (const extra of EXTRA_BRANDS) {
    seeds.push({ name: extra.name, nameAr: extra.nameAr, slug: extra.slug, logo: null })
  }

  seeds.sort((a, b) => a.name.localeCompare(b.name))
  mkdirSync(dirname(PATHS.curatedBrands), { recursive: true })
  writeFileSync(PATHS.curatedBrands, `${JSON.stringify(seeds, null, 2)}\n`, 'utf8')

  const withoutLogo = seeds.filter((s) => !s.logo)
  console.log(`wrote ${seeds.length} brands to ${PATHS.curatedBrands}`)
  if (withoutLogo.length > 0) {
    console.log(`  ${withoutLogo.length} without a logo: ${withoutLogo.map((s) => s.name).join(', ')}`)
  }
  return seeds
}
