// Slim, serialisable view of a guide for the hub. The full guide objects are
// large (steps, FAQ, sources); the hub only needs enough to list and search.
import type {
  GuideAudience,
  GuideCategory,
  GuideTopic,
  GuideZone,
  MaintenanceGuide,
} from '@/content/guides/types'
import { guideAudience, guideSearchText, guideTopic, splitGuideTitle } from '@/content/guides/hub'
import { quickOf } from '@/content/guides/quick'

export { splitGuideTitle }

export type HubGuide = {
  slug: string
  category: GuideCategory
  zone: GuideZone
  name: string // the part or symptom, before the colon in titleAr
  angle: string // what the guide answers, after the colon
  nameEn?: string
  search: string
  topic: GuideTopic
  audience: GuideAudience
  line: string // the quick layer's one-line answer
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
    topic: guideTopic(g),
    audience: guideAudience(g),
    line: quickOf(g.slug)?.oneLineAr ?? angle,
  }
}

export const guideHref = (slug: string) => `/guides/${encodeURIComponent(slug)}`
