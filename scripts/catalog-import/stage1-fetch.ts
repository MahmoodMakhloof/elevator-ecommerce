import { existsSync } from 'node:fs'
import { PATHS } from './config'
import { assertCrawlAllowed, cachePathFor, fetchText } from './http'
import { appendJsonl, readJsonl } from './jsonl'
import type { ListingRecord } from './types'

export const runFetch = async (): Promise<void> => {
  await assertCrawlAllowed()
  const listings = readJsonl<ListingRecord>(PATHS.listings)
  const pending = listings.filter((l) => !existsSync(cachePathFor(l.sourceUrl)))
  console.log(`${listings.length} products, ${pending.length} still to fetch`)

  let done = 0
  let failed = 0
  for (const listing of pending) {
    try {
      await fetchText(listing.sourceUrl)
    } catch (err) {
      failed++
      appendJsonl(PATHS.failures, {
        stage: 'fetch', url: listing.sourceUrl,
        reason: String(err), at: new Date().toISOString(),
      })
    }
    done++
    if (done % 100 === 0) {
      const pct = ((done / pending.length) * 100).toFixed(1)
      console.log(`  ${done}/${pending.length} (${pct}%), ${failed} failed`)
    }
  }
  console.log(`fetch complete: ${done} attempted, ${failed} failed`)
}
