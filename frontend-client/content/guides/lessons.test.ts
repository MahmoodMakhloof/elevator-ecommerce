import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ALL_GUIDES, guideBySlug } from './index'
import { cardOf, shareCards } from './cards'
import { HOME_PARTS } from './hub'
import { ELEVATOR_MODEL, GUIDE_LESSONS, SAFETY_LESSON } from './lessons'
import type { Show } from './lesson-types'
import { GUIDE_PLACES, PART_ORDER, VISIT_PLACES, neighbours, placeOf, spotOn } from './places'
import { SAFETY_CHAIN, fewestMeasures, lampsFor, liveAfter, suspects } from './chain'
import { STORE_GUIDES, guideForItem } from './store'
import { VISIT_CHECKLIST } from './tech'
import { SYMPTOM_TREES, treeProblems } from './trees'
import { GUIDE_VIEWS } from './views'

const dir = join(process.cwd(), 'public/models/guides')
type Data = { parts: Record<string, unknown>; clips: Record<string, { seconds: number }>; views?: Record<string, unknown>; v: string }
const model = (key: string): Data => JSON.parse(readFileSync(join(dir, `${key}.json`), 'utf8'))
const has = (m: Data, key: string) => Object.keys(m.parts).some((n) => n === key || n.split('_')[0] === key)

it('the parts on the home screens are taught, and each stands there once', () => {
  expect(HOME_PARTS.filter((slug) => !GUIDE_LESSONS[slug])).toEqual([])
  expect(new Set(HOME_PARTS).size).toBe(HOME_PARTS.length)
})

describe('what the lessons say about the 3D parts', () => {
  for (const [slug, l] of Object.entries(GUIDE_LESSONS)) {
    it(`${slug}: every piece, movement and moment is in the model`, () => {
      expect(guideBySlug(slug)).toBeDefined()
      const m = model(l.model.key)
      for (const it of l.model.items) expect([it.key, has(m, it.key)]).toEqual([it.key, true])
      expect(new Set(l.model.items.map((x) => x.key)).size).toBe(l.model.items.length)
      const mo = l.model.motion
      if (mo) {
        expect(m.clips[mo.clip]?.seconds).toBe(mo.seconds)
        const ts = mo.steps.map((s) => s.t)
        expect(ts).toEqual([...ts].sort((a, b) => a - b))
        expect(ts[0]).toBe(0)
        expect(ts.at(-1)!).toBeLessThan(mo.seconds)
      }
      const shows: (Show | undefined)[] = [...l.faults.map((f) => f.show), ...l.quiz.map((q) => q.show)]
      for (const s of shows) {
        if (!s) continue
        if (s.piece) expect([s.piece, l.model.items.some((x) => x.key === s.piece)]).toEqual([s.piece, true])
        if (s.clip) {
          expect([s.clip, !!m.clips[s.clip]]).toEqual([s.clip, true])
          expect(s.to ?? 0).toBeLessThanOrEqual(m.clips[s.clip].seconds)
          expect(s.from ?? 0).toBeLessThan(s.to ?? m.clips[s.clip].seconds)
        }
      }
    })
    it(`${slug}: teaches the reason, not only the step`, () => {
      expect(l.faults.length).toBeGreaterThanOrEqual(3)
      expect(l.quiz.length).toBeGreaterThanOrEqual(3)
      for (const q of l.quiz) {
        expect(q.options.length).toBe(3)
        expect(q.answer).toBeLessThan(q.options.length)
        expect(new Set(q.options).size).toBe(q.options.length)
        expect(q.whyAr.length).toBeGreaterThan(20)
      }
      // The right answer is not always in the same place.
      expect(l.ideaAr.length + l.likeAr.length).toBeGreaterThan(80)
    })
  }
  it('every model has its files and its pictures', () => {
    const keys = [...Object.values(GUIDE_LESSONS).map((l) => l.model.key), ELEVATOR_MODEL.key]
    expect(new Set(keys).size).toBe(keys.length)
    for (const k of keys) {
      for (const f of [`${k}.glb`, `${k}-ao.webp`]) expect([f, existsSync(join(dir, f))]).toEqual([f, true])
      const v = GUIDE_VIEWS[k]
      const kinds = ['', ...(v?.openSpots ? ['-parts'] : []), ...Object.keys(v?.viewSpots ?? {}).map((x) => `-${x}`)]
      for (const f of [`${k}-s.webp`, ...kinds.flatMap((x) => [`${k}${x}.webp`, `${k}${x}-m.webp`])]) expect([f, existsSync(join(process.cwd(), 'public/images/guides/3d', f))]).toEqual([f, true])
      expect([k, GUIDE_VIEWS[k]?.v]).toEqual([k, model(k).v])
    }
    // Nothing shipped that no page shows.
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.json'))) expect(keys).toContain(f.replace('.json', ''))
  })
  it('never suggests bridging a safety contact', () => {
    const text = JSON.stringify([GUIDE_LESSONS, SYMPTOM_TREES, SAFETY_CHAIN])
    expect(text).not.toMatch(/(^|[\s"«])(اعمل|ركّب|ضع|وصّل) كوبري/)
  })
})

describe('the map of the lift', () => {
  const m = model('elevator')
  it('names real pieces, close-ups and guides', () => {
    for (const p of GUIDE_PLACES) {
      expect([p.key, !!m.views?.[p.key]]).toEqual([p.key, true])
      expect(m.parts[p.pin]).toBeDefined()
      for (const x of p.parts) {
        expect([x.slug, !!GUIDE_LESSONS[x.slug]]).toEqual([x.slug, true])
        expect([x.node, !!m.parts[x.node]]).toEqual([x.node, true])
      }
    }
  })
  it('gives every lesson one place in the reading order', () => {
    expect([...PART_ORDER].sort()).toEqual(Object.keys(GUIDE_LESSONS).sort())
    expect(neighbours(PART_ORDER[0]).prev).toBeUndefined()
    expect(neighbours(PART_ORDER[0]).next).toBe(PART_ORDER[1])
    expect(placeOf('الكونتاكتور')?.key).toBe('panel')
  })
  it('a part is marked on its close-up: every place has the spot of each of its parts', () => {
    const spots = GUIDE_VIEWS[ELEVATOR_MODEL.key].viewSpots!
    for (const p of GUIDE_PLACES)
      for (const x of p.parts) {
        const at = spots[p.key]?.[x.node]
        expect([p.key, x.node, !!at && at.every((v) => v > 0 && v < 1)]).toEqual([p.key, x.node, true])
      }
    expect(spotOn('الكونتاكتور')).toMatchObject({ place: { key: 'panel' }, node: 'contactor' })
  })
  it('the visit walks real pieces, each in its own close-up', () => {
    // The rest are not places of this lift: with the owner, at a hydraulic lift's pump, and signing off.
    expect(VISIT_CHECKLIST.filter((g) => !VISIT_PLACES[g.key]).map((g) => g.key)).toEqual(['arrive', 'hydraulic', 'leave'])
    for (const g of VISIT_CHECKLIST) {
      const at = VISIT_PLACES[g.key]
      if (!at) continue
      expect([g.key, GUIDE_PLACES.some((p) => p.key === at.place)]).toEqual([g.key, true])
      // One piece (or none) for each of its checks.
      expect([g.key, at.nodes.length]).toEqual([g.key, g.items.length])
      for (const n of at.nodes) if (n) expect([n, has(m, n) || !!m.parts[n]]).toEqual([n, true])
    }
  })
  it('the lift itself runs its captioned trip', () => {
    expect(m.clips.work.seconds).toBe(ELEVATOR_MODEL.motion!.seconds)
  })
})

describe('the safety chain drill', () => {
  const m = model('elevator')
  it('stands on real pieces, in groups that follow each other', () => {
    for (const p of SAFETY_CHAIN) expect([p.node, !!m.parts[p.node]]).toEqual([p.node, true])
    const order = SAFETY_CHAIN.map((p) => p.group)
    expect(order).toEqual([...order].sort((a, b) => ['stop', 'door', 'lock'].indexOf(a) - ['stop', 'door', 'lock'].indexOf(b)))
  })
  it('has its own lesson, on the same points and with the reason behind each', () => {
    expect(SAFETY_LESSON.model.items.map((x) => x.key)).toEqual(SAFETY_CHAIN.map((p) => p.node))
    for (const x of SAFETY_LESSON.model.items) expect([x.key, has(m, x.key) || !!m.parts[x.key]]).toEqual([x.key, true])
    for (const q of SAFETY_LESSON.quiz) expect(q.answer).toBeLessThan(q.options.length)
    expect(SAFETY_LESSON.faults.length).toBeGreaterThanOrEqual(3)
  })
  it('loses the voltage after the open point and never before it', () => {
    for (let open = 0; open < SAFETY_CHAIN.length; open++) {
      SAFETY_CHAIN.forEach((_, i) => expect(liveAfter(open, i)).toBe(i < open))
      expect(suspects(open)).toContain(open)
      const l = lampsFor(open)
      expect(l[SAFETY_CHAIN[open].group]).toBe(false)
      if (!l.stop) expect(l.door).toBe(false)
      if (!l.door) expect(l.lock).toBe(false)
    }
    expect(fewestMeasures(8)).toBe(3)
    expect(fewestMeasures(1)).toBe(0)
  })
})

describe('symptom trees', () => {
  const m = model('elevator')
  it('there is one for every symptom guide', () => {
    expect(Object.keys(SYMPTOM_TREES).sort()).toEqual(ALL_GUIDES.filter((g) => g.category === 'symptom').map((g) => g.slug).sort())
  })
  for (const [slug, t] of Object.entries(SYMPTOM_TREES))
    it(`${slug}: every answer leads somewhere, once`, () => {
      expect(treeProblems(t)).toEqual([])
      for (const e of t.ends) {
        if (e.slug) expect([e.slug, !!guideBySlug(e.slug)]).toEqual([e.slug, true])
        expect(!!e.slug || !!e.to || !!e.stop).toBe(true)
      }
      for (const n of [...t.steps, ...t.ends].flatMap((x) => x.nodes ?? [])) expect([n, has(m, n) || !!m.parts[n]]).toEqual([n, true])
    })
})

describe('the picture a guide is shared with', () => {
  it('is there for the hub and every guide, one file each', () => {
    const cards = shareCards()
    expect(new Set(cards.map((c) => c.key)).size).toBe(cards.length)
    for (const g of ALL_GUIDES) expect([g.slug, cards.some((c) => c.key === cardOf(g.slug))]).toEqual([g.slug, true])
    for (const c of cards) expect([c.key, existsSync(join(process.cwd(), 'public/images/guides/og', `${c.key}.jpg`))]).toEqual([c.key, true])
  })
})

describe('the guide of a part in the store', () => {
  it('leads to parts that are taught', () => {
    for (const slug of STORE_GUIDES) expect([slug, !!GUIDE_LESSONS[slug]]).toEqual([slug, true])
  })
  it('goes by what the product is called, then by its shelf', () => {
    expect(guideForItem('كونتاكتور شنايدر 18 أمبير', 'electrical-components')).toBe('الكونتاكتور')
    expect(guideForItem('ريلاي سقوط فاز RM17TG00', 'relays')).toBe('الفاز-سيكونز')
    expect(guideForItem('سويتش باراشوت', 'safety-components')).toBe('باراشوت-المصعد')
    expect(guideForItem('كامة جان ليفت تركي عريضة', 'door-locks-and-cams')).toBe('الكامة')
    expect(guideForItem('كالون أوزلر تركي', 'door-locks-and-cams')).toBe('أقفال-الأبواب')
    // Named after its brake arm, but a machine.
    expect(guideForItem('ماكينة جيرلس زيل أبج ذراع فرامل يدوية', 'gearless-machines')).toBe('محرك-المصعد')
    // Names from the live store that a word or a shelf would send to the wrong lesson.
    expect(guideForItem('كارت سقوط فازات ماجيك لحماية المصعد', 'control-cards')).toBe('الفاز-سيكونز')
    expect(guideForItem('ريلاي سقوط أو عدم انتظام فازات', 'relays')).toBe('الفاز-سيكونز')
    expect(guideForItem('جهاز تصحيح أوجه الكهرباء (مصحح فازات) — تركي', 'transformers-and-chargers')).toBe('الفاز-سيكونز')
    expect(guideForItem('كارت انفرتر كاس KAS للمصعد', 'control-cards')).toBe('كارتة-التشغيل')
    expect(guideForItem('كارتة بريدج ماجيك مميز', 'control-cards')).toBe('البريدج')
    expect(guideForItem('كارتة باب فيرماتور انفرتر VVVF4', 'door-parts')).toBe('أبواب-المصعد')
    expect(guideForItem('كامة باب أوتوماتيك فيرماتور', 'door-parts')).toBe('أبواب-المصعد')
    expect(guideForItem('كامة باب مصعد TTI رفيعة — تركي', 'door-locks-and-cams')).toBe('الكامة')
    expect(guideForItem('سوستة بئر مصعد 30 سم', 'governors-and-safety-gear')).toBe('حفرة-المصعد')
    expect(guideForItem('بفر هيدروليك للمصعد موديل YHC80', 'hydraulic-units')).toBe('حفرة-المصعد')
    expect(guideForItem('لوحة صيانة بئر المصعد', 'control-panels')).toBe('حفرة-المصعد')
    expect(guideForItem('ترانس نصف كيلو للمصعد', 'transformers-and-chargers')).toBe('المحول')
    expect(guideForItem('وحدة أكسس كنترول للمصعد 3 ليد جديد', 'control-panels')).toBeUndefined()
    expect(guideForItem('علبة صيانة وتجميع للمصعد', 'control-panels')).toBeUndefined()
    expect(guideForItem('كاوتش ماكينة مصعد مخرم', 'sheaves-and-pulleys')).toBeUndefined()
    expect(guideForItem('شاحن 12 فولت', 'transformers-and-chargers')).toBeUndefined()
    expect(guideForItem('مروحة كابينة')).toBeUndefined()
  })
})
