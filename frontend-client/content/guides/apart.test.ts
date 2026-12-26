import { describe, expect, it } from 'vitest'
import { apart } from './apart'
import { GUIDE_LESSONS } from './lessons'
import { GUIDE_VIEWS } from './views'

const near = (p: { x: number; y: number }[]) => Math.min(...p.flatMap((a, i) => p.slice(i + 1).map((b) => Math.hypot(a.x - b.x, a.y - b.y))))

describe('numbers that would cover each other', () => {
  it('leaves those with room where they are', () => {
    const p = [{ x: 0, y: 0 }, { x: 40, y: 0 }, { x: 0, y: 40 }]
    expect(apart(p, 28)).toEqual(p)
  })
  it('parts a pair evenly, and two on one spot', () => {
    expect(apart([{ x: 0, y: 0, k: 'a' }, { x: 8, y: 0, k: 'b' }], 28)).toEqual([{ x: -10, y: 0, k: 'a' }, { x: 18, y: 0, k: 'b' }])
    expect(near(apart([{ x: 5, y: 5 }, { x: 5, y: 5 }], 28))).toBeGreaterThan(27)
  })
  it('makes every number of every part readable on a phone, close to its piece', () => {
    const W = 390, H = (390 * 3) / 4
    for (const l of Object.values(GUIDE_LESSONS)) {
      const v = GUIDE_VIEWS[l.model.key]
      for (const spots of [v.spots, v.openSpots]) {
        if (!spots) continue
        const names = Object.keys(spots)
        const at = l.model.items.flatMap((it) => {
          const k = names.find((n) => n === it.key) ?? names.find((n) => n.split('_')[0] === it.key)
          return k ? [{ x: spots[k][0] * W, y: spots[k][1] * H }] : []
        })
        const out = apart(at, 28)
        expect([l.model.key, near(out) > 24]).toEqual([l.model.key, true])
        expect([l.model.key, Math.max(...out.map((p, i) => Math.hypot(p.x - at[i].x, p.y - at[i].y))) < 34]).toEqual([l.model.key, true])
      }
    }
  })
})
