import { describe, expect, it } from 'vitest'
import { EMPTY_CHAT_MEMORY, MAX_SENT_TURNS, nextMemory, sendStart } from './memory'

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
})
