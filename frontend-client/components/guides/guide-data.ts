// What the guide's pages hand to the browser: names, pictures and search words, never the whole articles.
import { ALL_GUIDES, guideBySlug } from '@/content/guides'
import { GUIDE_SYMPTOMS, OWNER_SLUGS, guideSearchText, splitGuideTitle } from '@/content/guides/hub'
import { lessonOf } from '@/content/guides/lessons'
import { GUIDE_PLACES, PART_ORDER, type PlaceKey } from '@/content/guides/places'
import { quickOf } from '@/content/guides/quick'
import { SAFETY_GUIDE_SLUG, VISIT_GUIDE_SLUG } from '@/content/guides/tech'
import type { MaintenanceGuide } from '@/content/guides/types'
import { GUIDE_VIEWS } from '@/content/guides/views'
import { guideHref } from './href'

export { guideHref }

/** A picture of a 3D part: `-s` for lists, `-parts` taken apart, or one of its close-ups. */
export const partPicture = (key: string, kind = '') => `/images/guides/3d/${key}${kind}.webp${GUIDE_VIEWS[key] ? `?v=${GUIDE_VIEWS[key].v}` : ''}`

export interface PartCard {
  slug: string
  /** Its piece on the whole lift. */
  node: string
  nameAr: string
  ideaAr: string
  thumb: string
}
export interface PlaceCards {
  key: PlaceKey
  nameAr: string
  textAr: string
  parts: PartCard[]
}

const card = (slug: string, node = ''): PartCard => {
  const l = lessonOf(slug)!
  return { slug, node, nameAr: l.nameAr, ideaAr: l.ideaAr, thumb: partPicture(l.model.key, '-s') }
}

export const placeCards = (): PlaceCards[] => GUIDE_PLACES.map((p) => ({ key: p.key, nameAr: p.nameAr, textAr: p.textAr, parts: p.parts.map((x) => card(x.slug, x.node)) }))
export const partCard = (slug: string): PartCard | undefined => (lessonOf(slug) ? card(slug) : undefined)
export const HYDRAULIC_SLUG = PART_ORDER.at(-1)!

/** The guide's short name: the lesson's, else the title before its colon. */
export const shortName = (slug: string): string => {
  const g = guideBySlug(slug)
  return lessonOf(slug)?.nameAr ?? (g ? splitGuideTitle(g.titleAr)[0] : slug)
}

export interface IndexGroup {
  key: string
  titleAr: string
  items: { href: string; nameAr: string }[]
}

/** Every guide in one short list, in the order the lift is read. */
export function guideIndex(): IndexGroup[] {
  const item = (slug: string) => ({ href: guideHref(slug), nameAr: shortName(slug) })
  const faults = GUIDE_SYMPTOMS.filter((s) => guideBySlug(s.slug)?.category === 'symptom')
  return [
    { key: 'faults', titleAr: 'ابدأ من العطل', items: [...faults.map((s) => ({ href: guideHref(s.slug), nameAr: s.labelAr })), { href: '/fault-codes', nameAr: 'أكواد الأعطال' }] },
    ...GUIDE_PLACES.map((p) => ({ key: p.key, titleAr: p.nameAr, items: p.parts.map((x) => item(x.slug)) })),
    { key: 'more', titleAr: 'المصعد كله', items: [item(SAFETY_GUIDE_SLUG), item(VISIT_GUIDE_SLUG), item(HYDRAULIC_SLUG)] },
    { key: 'owner', titleAr: 'للمالك والراكب', items: OWNER_SLUGS.map(item) },
  ]
}

export interface FinderEntry {
  href: string
  nameAr: string
  lineAr: string
  thumb?: string
  search: string
}

const entry = (g: MaintenanceGuide): FinderEntry => ({
  href: guideHref(g.slug),
  nameAr: shortName(g.slug),
  lineAr: quickOf(g.slug)?.oneLineAr ?? splitGuideTitle(g.titleAr)[1],
  thumb: partCard(g.slug)?.thumb,
  search: guideSearchText(g),
})
export const finderEntries = (): FinderEntry[] => ALL_GUIDES.map(entry)
