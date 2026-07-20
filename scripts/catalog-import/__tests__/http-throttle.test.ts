import { test } from 'node:test'
import assert from 'node:assert/strict'
import { throttle } from '../http'
import { CRAWL } from '../config'

test('throttle serialises concurrent callers instead of letting them race', async () => {
  const CALLS = 3
  const timestamps: number[] = []

  await Promise.all(
    Array.from({ length: CALLS }, () =>
      throttle().then(() => {
        timestamps.push(Date.now())
      }),
    ),
  )

  assert.equal(timestamps.length, CALLS)

  const TOLERANCE_MS = 50
  for (let i = 1; i < timestamps.length; i++) {
    const gap = timestamps[i] - timestamps[i - 1]
    assert.ok(
      gap >= CRAWL.minIntervalMs - TOLERANCE_MS,
      `expected consecutive throttle() resolutions to be spaced by ~${CRAWL.minIntervalMs}ms, got ${gap}ms (timestamps: ${timestamps.join(', ')})`,
    )
  }
})
