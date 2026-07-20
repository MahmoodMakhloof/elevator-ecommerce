import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import sharp from 'sharp'
import { PATHS } from './config'
import { fetchBinary } from './http'
import { appendJsonl, readJsonl, writeJsonl } from './jsonl'
import type { EnrichedProduct, ImageRecord, OriginType, ReuseRisk } from './types'

const MANUFACTURER_DOMAINS = [
  'fujielectric.com', 'schneider-electric.com', 'chintglobal.com', 'ls-electric.com',
  'mitsubishielectric.com', 'sicor-spa.it', 'togami-elec.co.jp', 'wittur.com', 'sematic.com',
]
const MARKETPLACE_DOMAINS = ['alibaba.com', 'made-in-china.com', 'amazon.', 'aliexpress.com', 'ebay.']

export const classifyOrigin = (url: string): { originType: OriginType; reuseRisk: ReuseRisk } => {
  const host = (() => {
    try { return new URL(url).hostname.toLowerCase() } catch { return '' }
  })()
  if (host.includes('egylifts.com')) return { originType: 'competitor', reuseRisk: 'high' }
  if (MANUFACTURER_DOMAINS.some((d) => host.includes(d))) return { originType: 'manufacturer', reuseRisk: 'low' }
  if (MARKETPLACE_DOMAINS.some((d) => host.includes(d))) return { originType: 'marketplace', reuseRisk: 'medium' }
  return { originType: 'unknown', reuseRisk: 'medium' }
}

export const mediaPathFor = (familySlug: string, index: number, external = false): string =>
  `media/${external ? 'external' : 'products'}/${familySlug}/${String(index + 1).padStart(2, '0')}.webp`

const download = async (
  url: string, familySlug: string, index: number, external: boolean,
  byHash: Map<string, ImageRecord>,
): Promise<ImageRecord> => {
  const buf = await fetchBinary(url)
  const sha256 = createHash('sha256').update(buf).digest('hex')

  const seen = byHash.get(sha256)
  if (seen) {
    if (!seen.usedByFamilies.includes(familySlug)) seen.usedByFamilies.push(familySlug)
    return seen
  }

  const relPath = mediaPathFor(familySlug, index, external)
  const absPath = resolve(PATHS.data, relPath)
  mkdirSync(dirname(absPath), { recursive: true })
  // sharp throws (rejects) on bytes it cannot decode as an image — the caller
  // catches this so a corrupt/HTML-error response never aborts the run.
  const image = sharp(buf)
  const meta = await image.metadata()
  await image.webp({ quality: 82 }).toFile(absPath)

  const { originType, reuseRisk } = classifyOrigin(url)
  const record: ImageRecord = {
    path: relPath, sha256, sourceUrl: url, originType, reuseRisk,
    width: meta.width ?? 0, height: meta.height ?? 0, usedByFamilies: [familySlug],
  }
  byHash.set(sha256, record)
  return record
}

export const runMedia = async (): Promise<void> => {
  const products = readJsonl<EnrichedProduct>(PATHS.enriched)
  const byHash = new Map<string, ImageRecord>()
  const byUrl = new Map<string, ImageRecord>()
  for (const r of readJsonl<ImageRecord>(PATHS.images)) {
    byHash.set(r.sha256, r)
    byUrl.set(r.sourceUrl, r)
  }

  const externalFile = resolve(PATHS.raw, 'external-candidates.json')
  const external: Record<string, string[]> = existsSync(externalFile)
    ? (JSON.parse(readFileSync(externalFile, 'utf8')) as Record<string, string[]>)
    : {}
  if (Object.keys(external).length === 0) console.log('external candidates: none — skipping')

  const doneFamilies = new Set<string>()
  let downloaded = 0
  let failed = 0

  for (const product of products) {
    const urls = [...product.imageUrls]
    if (!doneFamilies.has(product.familySlug)) {
      urls.push(...(external[product.familySlug] ?? []))
      doneFamilies.add(product.familySlug)
    }

    const paths: string[] = []
    let i = 0
    for (const url of urls) {
      const isExternal = !url.includes('egylifts.com')
      const relPath = mediaPathFor(product.familySlug, i, isExternal)

      // Reuse by exact source URL (already downloaded this run or a prior run)
      // via a Map lookup rather than scanning byHash.values() per image — with
      // ~4k products and hundreds of images that linear scan would be O(n^2).
      const existing = byUrl.get(url)
      if (existing) {
        if (!existing.usedByFamilies.includes(product.familySlug)) {
          existing.usedByFamilies.push(product.familySlug)
        }
        paths.push(existing.path)
        i++
        continue
      }
      if (existsSync(resolve(PATHS.data, relPath))) { paths.push(relPath); i++; continue }
      try {
        const record = await download(url, product.familySlug, i, isExternal, byHash)
        byUrl.set(url, record)
        paths.push(record.path)
        downloaded++
      } catch (err) {
        failed++
        appendJsonl(PATHS.failures, {
          stage: 'media', url, reason: String(err), at: new Date().toISOString(),
        })
      }
      i++
    }
    product.images = paths
  }

  writeJsonl(PATHS.enriched, products)
  writeJsonl(PATHS.images, [...byHash.values()])
  const withoutImage = products.filter((p) => p.images.length === 0).length
  console.log(
    `media complete: ${downloaded} downloaded, ${byHash.size} unique images, ` +
    `${failed} failed, ${withoutImage} products WITHOUT an image`,
  )
}
