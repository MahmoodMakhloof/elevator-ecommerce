// Pure data types — NO React/Next imports. Consumed by the website AND the
// chatbot KB generator (scripts/generate-chatbot-kb.ts).

export const CATALOG_CATEGORIES = [
  'محركات', 'أبواب', 'لوحات تحكم', 'كابلات', 'قضبان', 'معدات سلامة', 'إكسسوارات',
] as const
export type CatalogCategory = (typeof CATALOG_CATEGORIES)[number]

export type GuideCategory = 'electrical' | 'mechanical' | 'foundational' | 'symptom'

export const STEP_KEYS = ['identify', 'isolate', 'cause', 'repair', 'follow_up'] as const
export type StepKey = (typeof STEP_KEYS)[number]

export const STEP_TITLES_AR: Record<StepKey, string> = {
  identify: 'تحديد العطل',
  isolate: 'حصر العطل',
  cause: 'سبب العطل',
  repair: 'إصلاح العطل',
  follow_up: 'متابعة العطل',
}

export type GuideList = { intro?: string; ordered?: boolean; items: string[] }

export type GuideStep = {
  key: StepKey
  titleAr?: string          // overrides the default STEP_TITLES_AR heading (for foundational/reference content)
  body?: string[]           // paragraphs (optional when the step is list-only)
  list?: GuideList          // optional labeled/ordered list (أ/ب/ج)
}

export type FaqItem = { q: string; a: string }

export type MaintenanceGuide = {
  slug: string                          // Arabic, URL segment, e.g. 'الأوفرلود'
  category: GuideCategory
  titleAr: string                       // H1
  metaTitleAr: string                   // <title>
  metaDescriptionAr: string             // 150–160 chars
  keywords: string[]
  componentNameEn?: string
  summaryAr: string[]                   // intro paragraphs ("ما هو ...؟")
  symptoms: string[]                    // أعراض العطل (feeds chatbot + FAQ)
  steps: GuideStep[]                    // exactly the 5 STEP_KEYS, in order
  safetyWarnings: string[]              // rendered as callouts; ALWAYS >= 1
  relatedPartCategories: CatalogCategory[]
  relatedPartKeywords?: string[]        // search terms to surface parts
  faq: FaqItem[]
  relatedGuides?: string[]              // slugs
  updatedAt: string                     // 'YYYY-MM-DD'
}

/** Throws with a descriptive message if any guide violates an invariant. */
export function validateGuides(guides: MaintenanceGuide[]): void {
  const slugs = new Set<string>()
  for (const g of guides) {
    if (slugs.has(g.slug)) throw new Error(`duplicate slug: ${g.slug}`)
    slugs.add(g.slug)
    if (!g.slug.trim()) throw new Error(`empty slug on "${g.titleAr}"`)
    // Fault & symptom guides follow the full 5-step framework; foundational
    // reference content may use fewer steps (1–5), but always a valid,
    // in-order, non-repeating subset of STEP_KEYS.
    const requiresFiveSteps = g.category !== 'foundational'
    if (requiresFiveSteps && g.steps.length !== STEP_KEYS.length)
      throw new Error(`${g.slug}: expected ${STEP_KEYS.length} steps, got ${g.steps.length}`)
    if (g.steps.length < 1) throw new Error(`${g.slug}: needs at least 1 step`)
    let lastIdx = -1
    g.steps.forEach((s) => {
      const idx = (STEP_KEYS as readonly string[]).indexOf(s.key)
      if (idx === -1) throw new Error(`${g.slug}: invalid step key ${s.key}`)
      if (idx <= lastIdx) throw new Error(`${g.slug}: step keys must be in order and unique (at ${s.key})`)
      lastIdx = idx
      if (!(s.body?.length) && !s.list) throw new Error(`${g.slug}: step ${s.key} is empty`)
    })
    if (g.safetyWarnings.length < 1) throw new Error(`${g.slug}: needs >=1 safety warning`)
    if (g.metaDescriptionAr.length < 80 || g.metaDescriptionAr.length > 180)
      throw new Error(`${g.slug}: metaDescriptionAr length ${g.metaDescriptionAr.length} out of 80–180`)
    for (const c of g.relatedPartCategories)
      if (!(CATALOG_CATEGORIES as readonly string[]).includes(c))
        throw new Error(`${g.slug}: invalid category "${c}"`)
  }
}
