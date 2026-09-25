// Slim, serialisable view of a guide for the hub. The full guide objects are
// large (steps, FAQ, sources); the hub only needs enough to list and search.
import type {
  GuideCategory,
  GuideZone,
  MaintenanceGuide,
} from '@/content/guides/types'

export type HubGuide = {
  slug: string
  category: GuideCategory
  zone: GuideZone
  name: string // the part or symptom, before the colon in titleAr
  angle: string // what the guide answers, after the colon
  nameEn?: string
  search: string
}

export function splitGuideTitle(title: string): [string, string] {
  const i = title.indexOf(':')
  if (i === -1) return [title.trim(), '']
  return [title.slice(0, i).trim(), title.slice(i + 1).trim()]
}

export function toHubGuide(g: MaintenanceGuide): HubGuide {
  const [name, angle] = splitGuideTitle(g.titleAr)
  return {
    slug: g.slug,
    category: g.category,
    zone: g.zone,
    name,
    angle,
    nameEn: g.componentNameEn,
    search: [g.titleAr, g.componentNameEn ?? '', ...g.keywords, ...g.symptoms].join(
      ' ',
    ),
  }
}

export const guideHref = (slug: string) => `/guides/${encodeURIComponent(slug)}`
