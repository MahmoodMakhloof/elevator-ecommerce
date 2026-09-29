import { describe, expect, it } from 'vitest'
import { EMPTY_CHAT_MEMORY, MAX_SENT_TURNS, nextMemory, sendableTurns, sendStart } from './memory'

describe('sendStart', () => {
  it('starts after the turns the summary already covers', () => {
    expect(sendStart(20, { ...EMPTY_CHAT_MEMORY, coveredCount: 9 })).toBe(9)
    expect(sendStart(5, EMPTY_CHAT_MEMORY)).toBe(0)
  })

  it('never sends more than the API accepts', () => {
    expect(sendStart(80, EMPTY_CHAT_MEMORY)).toBe(80 - MAX_SENT_TURNS)
  })
})

describe('nextMemory', () => {
  it('advances coverage from where this request started', () => {
    const m = nextMemory({ ...EMPTY_CHAT_MEMORY, coveredCount: 9 }, 9, {
      summary: 'جديد',
      summarizedCount: 8,
      recentProducts: [{ name: 'كالون', slug: 'كالون-باب' }],
    })
    expect(m).toEqual({ summary: 'جديد', coveredCount: 17, recentProducts: [{ name: 'كالون', slug: 'كالون-باب' }] })
  })

  it('keeps coverage when nothing was summarized', () => {
    const before = { summary: 'قديم', coveredCount: 9, recentProducts: [] }
    expect(nextMemory(before, 9, { summary: 'قديم', summarizedCount: 0, recentProducts: [] }).coveredCount).toBe(9)
  })

  it('keeps what it had when an older backend omits the fields', () => {
    const before = { summary: 'قديم', coveredCount: 3, recentProducts: [{ name: 'ريلاي', slug: null }] }
    expect(nextMemory(before, 3, {})).toEqual(before)
  })

  it('moves the send window twice across two successive summarizations', () => {
    const m1 = nextMemory(EMPTY_CHAT_MEMORY, 0, { summary: 's1', summarizedCount: 6, recentProducts: [] })
    expect(m1.coveredCount).toBe(6)
    const from2 = sendStart(14, m1)
    expect(from2).toBe(6)
    const m2 = nextMemory(m1, from2, { summary: 's2', summarizedCount: 4, recentProducts: [] })
    expect(m2.coveredCount).toBe(10)
    expect(sendStart(16, m2)).toBe(10)
  })
})

describe('sendStart clamp', () => {
  it('never exceeds the transcript length', () => {
    expect(sendStart(3, { ...EMPTY_CHAT_MEMORY, coveredCount: 9 })).toBe(3)
  })
})

describe('sendableTurns', () => {
  const err = { role: 'model' as const, text: 'حصل خطأ', isError: true as const }

  it('never includes client-only error bubbles', () => {
    const out = sendableTurns([{ role: 'user', text: 'a' }, err, { role: 'user', text: 'b' }])
    expect(out).toEqual([{ role: 'user', text: 'a' }, { role: 'user', text: 'b' }])
  })

  it('keeps indices aligned with coveredCount after an error', () => {
    // covered 2 turns (u1, m1); then a failed round left u2 + an error bubble
    const shown = [
      { role: 'user' as const, text: 'u1' },
      { role: 'model' as const, text: 'm1' },
      { role: 'user' as const, text: 'u2' },
      err,
      { role: 'user' as const, text: 'u3' },
    ]
    const all = sendableTurns(shown)
    expect(all.length).toBe(4)
    const from = sendStart(all.length, { ...EMPTY_CHAT_MEMORY, coveredCount: 2 })
    expect(all.slice(from).map((t) => t.text)).toEqual(['u2', 'u3'])
  })
})
