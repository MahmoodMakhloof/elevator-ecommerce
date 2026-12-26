// From a product back to the faults it repairs: the lessons name what to buy for each fault (buy.ts), and here the same
// lines are read the other way, so whoever opens the part sees when it is the one at fault. Pure data, no React/DOM.
import { WANTS, type Want, type WantKey } from './buy'
import { GUIDE_LESSONS } from './lessons'
import type { LessonFault } from './lesson-types'
import { guideForItem } from './store'

export type NeededFor = { slug: string; fault: LessonFault }

/** Which of the wanted parts a product is: its shelf, and the words its name must carry. */
export function wantsOf(name: string, shelf?: string | null): WantKey[] {
  if (!shelf) return []
  return (Object.keys(WANTS) as WantKey[]).filter((key) => {
    const w: Want = WANTS[key]
    return w.shelf === shelf && (w.words ?? '').split(' ').filter(Boolean).every((word) => name.includes(word))
  })
}

/** The faults a product repairs: its own lesson's first, then those it is the first thing to buy for. */
export function neededFor(name: string, shelf?: string | null, most = 3): NeededFor[] {
  const keys = wantsOf(name, shelf)
  if (!keys.length) return []
  const own = guideForItem(name, shelf)
  const found = Object.entries(GUIDE_LESSONS).flatMap(([slug, lesson]) =>
    lesson.faults.flatMap((fault) => {
      const at = Math.min(...keys.map((k) => { const i = fault.buy?.indexOf(k) ?? -1; return i < 0 ? 99 : i }))
      return at < 99 ? [{ slug, fault, at: at + (slug === own ? 0 : 10) }] : []
    }),
  )
  return found.sort((a, b) => a.at - b.at).slice(0, most).map(({ slug, fault }) => ({ slug, fault }))
}
