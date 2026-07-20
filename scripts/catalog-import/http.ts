import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { CRAWL, PATHS } from './config'

let lastRequestAt = 0
let throttleQueue: Promise<void> = Promise.resolve()

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

/**
 * Serialised via a promise chain: concurrent callers queue instead of all
 * reading the same stale `lastRequestAt` and then firing at once. This is what
 * enforces "1 req/sec, single connection" structurally rather than by caller
 * discipline.
 */
export const throttle = (): Promise<void> => {
  const next = throttleQueue.then(async () => {
    const wait = CRAWL.minIntervalMs - (Date.now() - lastRequestAt)
    if (wait > 0) await sleep(wait)
    lastRequestAt = Date.now()
  })
  throttleQueue = next.catch(() => undefined)
  return next
}

const request = async (url: string): Promise<Response> => {
  let lastError: unknown
  for (let attempt = 1; attempt <= CRAWL.maxRetries; attempt++) {
    await throttle()
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': CRAWL.userAgent, 'Accept-Language': 'ar,en;q=0.8' },
        signal: AbortSignal.timeout(CRAWL.timeoutMs),
        redirect: 'follow',
      })
      if (res.status >= 500 || res.status === 429) throw new Error(`HTTP ${res.status}`)
      return res
    } catch (err) {
      lastError = err
      await sleep(1000 * 2 ** attempt)
    }
  }
  throw new Error(`fetch failed after ${CRAWL.maxRetries} attempts: ${url} — ${String(lastError)}`)
}

export const cachePathFor = (url: string): string =>
  resolve(PATHS.pages, `${createHash('sha1').update(url).digest('hex')}.html`)

/** Fetches text, caching to disk so re-runs never re-request. */
export const fetchText = async (url: string, useCache = true): Promise<string> => {
  const cached = cachePathFor(url)
  if (useCache && existsSync(cached)) return readFileSync(cached, 'utf8')
  const res = await request(url)
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`)
  const body = await res.text()
  mkdirSync(PATHS.pages, { recursive: true })
  writeFileSync(cached, body, 'utf8')
  return body
}

export const fetchBinary = async (url: string): Promise<Buffer> => {
  const res = await request(url)
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`)
  return Buffer.from(await res.arrayBuffer())
}

/** Aborts the crawl if the site starts disallowing everything. */
export const assertCrawlAllowed = async (): Promise<void> => {
  const res = await fetch(`${CRAWL.origin}/robots.txt`, {
    headers: { 'User-Agent': CRAWL.userAgent },
    signal: AbortSignal.timeout(CRAWL.timeoutMs),
  })
  if (!res.ok) return
  const directives = (await res.text())
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#'))
  if (directives.some((l) => /^disallow:\s*\/\s*$/i.test(l))) {
    throw new Error('robots.txt now disallows crawling — aborting')
  }
}
