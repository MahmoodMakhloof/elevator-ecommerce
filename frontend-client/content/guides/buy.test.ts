import { describe, expect, it } from 'vitest'
import { ALL_GUIDES } from '.'
import { GUIDE_BUY, WANTS, uniqueWants, wantParam, type Want } from './buy'
import { GUIDE_LESSONS, SAFETY_LESSON } from './lessons'
import { GUIDE_PLACES, PLACE_KEYS } from './places'
import { PLACE_SHELF, STORE_PLACES, guideOfShelf, storePlaceOf } from './shelves'
import { SYMPTOM_TREES } from './trees'

const shelves = STORE_PLACES.flatMap((p) => p.shelves)

/** Nothing is bought for these: the answer is a reading, a switch someone left, or people first. */
const NO_PART = ['القراءة صفر والدائرة تعمل', 'المصعد لا يعمل بعد زيارة صيانة']
const NO_PART_ENDS = ['rescue', 'lookup', 'dust', 'watch']

describe('what to buy for a fault', () => {
  it('names a part for every fault of every lesson, or says there is none', () => {
    const without = [...Object.values(GUIDE_LESSONS), SAFETY_LESSON].flatMap((l) => l.faults.filter((f) => !f.buy?.length).map((f) => f.seeAr))
    expect(without.sort()).toEqual([...NO_PART].sort())
  })

  it('names a part for every cause a complaint leads to', () => {
    const without = Object.values(SYMPTOM_TREES).flatMap((t) => t.ends.filter((e) => !e.buy?.length).map((e) => e.id))
    expect([...new Set(without)].sort()).toEqual([...NO_PART_ENDS].sort())
  })

  it('names the parts of every guide about a part, a complaint or the safety chain', () => {
    for (const slug of [...Object.keys(GUIDE_LESSONS), ...Object.keys(SYMPTOM_TREES), 'دائرة-الأمان']) expect([slug, GUIDE_BUY[slug]?.length ?? 0]).not.toEqual([slug, 0])
    for (const slug of Object.keys(GUIDE_BUY)) expect(ALL_GUIDES.some((g) => g.slug === slug), slug).toBe(true)
  })

  it('stays short: three parts at most, each once', () => {
    const lists = [...Object.values(GUIDE_BUY), ...[...Object.values(GUIDE_LESSONS), SAFETY_LESSON].flatMap((l) => l.faults.map((f) => f.buy ?? [])), ...Object.values(SYMPTOM_TREES).flatMap((t) => t.ends.map((e) => e.buy ?? []))]
    for (const l of lists) expect([l.length <= 3, new Set(l).size]).toEqual([true, l.length])
  })

  it('sends every part the store sells to a shelf that exists, in a form the server reads', () => {
    for (const [key, w] of Object.entries(WANTS) as [string, Want][]) {
      expect(w.nameAr.length, key).toBeGreaterThan(2)
      if (!w.shelf) continue
      expect([key, shelves.some((s) => s.slug === w.shelf)]).toEqual([key, true])
      expect(w.words ?? '', key).not.toMatch(/[~,]/)
      expect(wantParam(w)).toBe(w.words ? `${w.shelf}~${w.words}` : w.shelf)
    }
    expect(wantParam(WANTS.brakeLining)).toBeNull()
  })

  it('asks for a part once, however many faults name it', () => {
    expect(uniqueWants([['bridge', 'cam'], undefined, ['cam', 'lock']])).toEqual(['bridge', 'cam', 'lock'])
  })
})

describe("the store's shelves by the part of the lift", () => {
  it('ties each place of the guide to where its parts are sold', () => {
    for (const key of PLACE_KEYS) expect([key, !!storePlaceOf(PLACE_SHELF[key])]).toEqual([key, true])
    for (const p of STORE_PLACES) if (p.place) expect(GUIDE_PLACES.some((x) => x.key === p.place)).toBe(true)
  })

  it('leads each shelf to a lesson that exists', () => {
    for (const s of shelves) if (s.guide) expect([s.slug, !!GUIDE_LESSONS[s.guide]]).toEqual([s.slug, true])
    expect(guideOfShelf('door-cams')).toBe('الكامة')
    expect(guideOfShelf('oils-and-lubricants')).toBeUndefined()
  })

  it('has every part once', () => {
    const slugs = STORE_PLACES.flatMap((p) => [p.slug, ...p.shelves.map((s) => s.slug)])
    expect(new Set(slugs).size).toBe(slugs.length)
  })
})
