// Pure data types — NO React/Next/React Native imports. Consumed by the website,
// the customer app (synced copy) AND the chatbot KB generator
// (scripts/generate-chatbot-kb.ts).

export const CATALOG_CATEGORIES = [
  'محركات', 'أبواب', 'لوحات تحكم', 'كابلات', 'قضبان', 'معدات سلامة', 'إكسسوارات',
] as const
export type CatalogCategory = (typeof CATALOG_CATEGORIES)[number]

export type GuideCategory = 'electrical' | 'mechanical' | 'foundational' | 'symptom'

// Where the subject of the guide physically lives. Drives the location diagram.
export const GUIDE_ZONES = ['machine', 'controller', 'shaft', 'cabin', 'landing', 'system'] as const
export type GuideZone = (typeof GUIDE_ZONES)[number]

export const ZONE_LABELS_AR: Record<GuideZone, string> = {
  machine: 'حيّز الماكينة',
  controller: 'لوحة التحكم',
  shaft: 'البئر ومسار الحركة',
  cabin: 'الكابينة',
  landing: 'باب الدور',
  system: 'المنظومة كاملة',
}

export const STEP_KEYS = ['identify', 'isolate', 'cause', 'repair', 'follow_up'] as const
export type StepKey = (typeof STEP_KEYS)[number]

export const STEP_TITLES_AR: Record<StepKey, string> = {
  identify: 'وصف الحالة',
  isolate: 'محاور الفحص',
  cause: 'الأسباب المحتملة',
  repair: 'مسار المعالجة',
  follow_up: 'التحقق والتوثيق',
}

export type GuideList = { intro?: string; ordered?: boolean; items: string[] }

export type GuideStep = {
  key: StepKey
  titleAr?: string          // overrides the default STEP_TITLES_AR heading (for foundational/reference content)
  body?: string[]           // paragraphs (optional when the step is list-only)
  list?: GuideList          // optional labeled/ordered list (أ/ب/ج)
}

// ---- «الدليل السريع»: additive layer (packages/guides/quick.ts), never required by a guide.
export const GUIDE_TOPICS = ['doors', 'power', 'control', 'machine', 'safety', 'general'] as const
export type GuideTopic = (typeof GUIDE_TOPICS)[number]

export const GUIDE_TOPIC_LABELS_AR: Record<GuideTopic, string> = {
  doors: 'الأبواب والأقفال',
  power: 'الكهرباء والحماية',
  control: 'التحكم والحساسات',
  machine: 'الماكينة والحركة',
  safety: 'السلامة والإنقاذ',
  general: 'الاستخدام والصيانة',
}

export type GuideAudience = 'owner' | 'technician' | 'both'
export type GuideLevel = 'easy' | 'medium' | 'expert'

export type GuideQuick = {
  topic: GuideTopic
  audience: GuideAudience
  level: GuideLevel
  oneLineAr: string          // what this guide answers, in one line
  causes: string[]           // «الأسباب المحتملة»: simplest-to-check first (NOT a frequency claim)
  ownerChecks: string[]      // «افحص بنفسك»: observation only, safe for a non-technician
  techOnly: string[]         // «فني معتمد فقط»: the stop line
  stopNow?: string[]         // «توقف فورًا واتصل»: extra danger signs for this guide
  synonyms: string[]         // how people actually say it (Egyptian Arabic), feeds search
  faultCodes?: boolean       // the guide is about a display/drive code: link to /fault-codes
}

export type FaqItem = { q: string; a: string }

export type MaintenanceGuide = {
  slug: string                          // Arabic, URL segment, e.g. 'الأوفرلود'
  category: GuideCategory
  zone: GuideZone                       // where it sits in the elevator
  titleAr: string                       // H1
  metaTitleAr: string                   // <title>
  metaDescriptionAr: string             // 150–160 chars
  keywords: string[]
  componentNameEn?: string
  summaryAr: string[]                   // intro paragraphs ("ما هو ...؟")
  symptoms: string[]                    // أعراض العطل (feeds chatbot + FAQ)
  steps: GuideStep[]                    // exactly the 5 STEP_KEYS, in order
  safetyWarnings: string[]              // rendered as callouts; ALWAYS >= 1
  ownerActions: string[]
  stopConditions: string[]
  correctionAr: string
  sources: { title: string; url: string; scope: string }[]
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
    if (!g.ownerActions?.length || !g.stopConditions?.length || !g.correctionAr?.trim())
      throw new Error(`${g.slug}: missing audience guidance or review note`)
    if (!g.sources?.length || g.sources.some(s => !s.title.trim() || !s.scope.trim() || !s.url.startsWith('https://')))
      throw new Error(`${g.slug}: needs scoped HTTPS sources`)
    if (!(GUIDE_ZONES as readonly string[]).includes(g.zone))
      throw new Error(`${g.slug}: invalid zone "${g.zone}"`)
    if (g.metaDescriptionAr.length < 80 || g.metaDescriptionAr.length > 180)
      throw new Error(`${g.slug}: metaDescriptionAr length ${g.metaDescriptionAr.length} out of 80–180`)
    for (const c of g.relatedPartCategories)
      if (!(CATALOG_CATEGORIES as readonly string[]).includes(c))
        throw new Error(`${g.slug}: invalid category "${c}"`)
  }
  for (const g of guides)
    for (const related of g.relatedGuides ?? [])
      if (!slugs.has(related)) throw new Error(`${g.slug}: unknown related guide ${related}`)
}
