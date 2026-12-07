// Slim, serialisable view of a guide for the hub. The full guide objects are
// large (steps, FAQ, sources); the hub only needs enough to list and search.
import type {
  GuideCategory,
  GuideZone,
  MaintenanceGuide,
} from '@/content/guides/types'
import { guideSearchText, splitGuideTitle } from '@/content/guides/hub'

export { splitGuideTitle }

export type HubGuide = {
  slug: string
  category: GuideCategory
  zone: GuideZone
  name: string // the part or symptom, before the colon in titleAr
  angle: string // what the guide answers, after the colon
  nameEn?: string
  search: string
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
    search: guideSearchText(g),
  }
}

export const guideHref = (slug: string) => `/guides/${encodeURIComponent(slug)}`
