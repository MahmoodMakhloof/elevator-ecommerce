import { MaintenanceGuide, GuideCategory, validateGuides } from './types'
import { overload } from './overload.data'

// Guides are registered here as their .data.ts files are added.
export const ALL_GUIDES: MaintenanceGuide[] = [overload]

validateGuides(ALL_GUIDES)

export const guideBySlug = (slug: string): MaintenanceGuide | undefined =>
  ALL_GUIDES.find((g) => g.slug === slug)

export const guidesByCategory = (cat: GuideCategory): MaintenanceGuide[] =>
  ALL_GUIDES.filter((g) => g.category === cat)

export const allGuideSlugs = (): string[] => ALL_GUIDES.map((g) => g.slug)
