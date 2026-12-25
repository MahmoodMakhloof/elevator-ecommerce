// Hub data shared by the website (/guides) and the customer app (guides hub).
// Pure data and string helpers only: no React, DOM, Next or React Native.
import type { GuideAudience, GuideCategory, GuideTopic, MaintenanceGuide } from './types'
import { GUIDE_QUICK, GUIDE_SYNONYM_GROUPS } from './quick'
import { GUIDE_TECH } from './tech'

/** Symptoms people actually type, in the order they are most often searched. */
export const GUIDE_SYMPTOMS: { key: string; labelAr: string; slug: string; to?: 'fault-codes' }[] = [
  { key: 'notMoving', labelAr: 'المصعد لا يتحرك', slug: 'المصعد-لا-يتحرك' },
  { key: 'doorWontClose', labelAr: 'الباب لا يُغلق', slug: 'أبواب-المصعد-لا-تغلق' },
  { key: 'stuckBetween', labelAr: 'متوقف بين الدورين', slug: 'المصعد-يقف-بين-الأدوار' },
  { key: 'loudNoise', labelAr: 'صوت عالي', slug: 'المصعد-يصدر-صوت-عالي' },
  { key: 'vibration', labelAr: 'يهتز أثناء الحركة', slug: 'المصعد-يهتز' },
  { key: 'wrongLevel', labelAr: 'لا يقف على مستوى الدور', slug: 'حساسات-المصعد' },
  { key: 'buttons', labelAr: 'الأزرار لا تعمل', slug: 'لوحة-الطلبات' },
  { key: 'breakerTrips', labelAr: 'قاطع الكهرباء يفصل', slug: 'قاطع-التيار' },
  { key: 'faultCode', labelAr: 'ظهر كود عطل', slug: 'كارتة-التشغيل', to: 'fault-codes' },
]

/** The entrapment guide («محتجز داخل المصعد الآن؟» banner on the hub). */
export const GUIDE_ENTRAPMENT_SLUG = 'المصعد-يقف-بين-الأدوار'

/** Each path is a real reading order: read the first guide before the second. */
export const GUIDE_READING_PATHS: {
  key: 'owner' | 'technician'
  audienceAr: string
  titleAr: string
  textAr: string
  slugs: string[]
}[] = [
  {
    key: 'owner',
    audienceAr: 'للمالك والراكب',
    titleAr: 'لاحظ، سجّل، بلّغ.',
    textAr: 'استخدام آمن، علامات تستدعي إيقاف المصعد، وخطة صيانة تحاسب عليها الشركة.',
    slugs: ['إرشادات-استخدام-المصعد', 'المصعد-يقف-بين-الأدوار', 'اشتراطات-الصيانة'],
  },
  {
    key: 'technician',
    audienceAr: 'للفني المؤهل',
    titleAr: 'افحص بالدليل، لا بالتخمين.',
    textAr: 'من الكود إلى مكان العطل: ابدأ بدائرة الأمان، ثم الكارت، ثم الانفرتر، واختم بفحوص الزيارة.',
    slugs: ['دائرة-الأمان', 'كارتة-التشغيل', 'الانفرتر', 'فحوص-زيارة-الصيانة'],
  },
]

/** The technician's reminder list shown on fault/symptom guides (ticked per session only). */
export const TECH_CHECKLIST_AR: string[] = [
  'تسجيل الطراز والعطل وحالة الركاب',
  'مراجعة دليل المصنع والمخطط المناسبين',
  'تأمين الموقع والطاقة قبل التدخل',
  'توثيق السبب والقياسات والإجراء',
  'إتمام اختبارات إعادة الخدمة المطلوبة وتسجيلها',
]

export const CATEGORY_LABELS_AR: Record<GuideCategory, string> = {
  symptom: 'من العَرَض إلى الفحص',
  electrical: 'الكهرباء والتحكم',
  mechanical: 'الميكانيكا والسلامة',
  foundational: 'الاستخدام والمعرفة الأساسية',
}

/** "فرامل المصعد: الوظيفة…" → ["فرامل المصعد", "الوظيفة…"]. */
export function splitGuideTitle(title: string): [string, string] {
  const i = title.indexOf(':')
  if (i === -1) return [title.trim(), '']
  return [title.slice(0, i).trim(), title.slice(i + 1).trim()]
}

/** Everything a reader may type to find a guide: title, part name (EN), keywords, symptoms, the quick layer. */
export function guideSearchText(g: MaintenanceGuide): string {
  const q = GUIDE_QUICK[g.slug]
  return [g.titleAr, g.componentNameEn ?? '', ...g.keywords, ...g.symptoms, ...(q ? [...q.synonyms, q.oneLineAr, ...q.causes] : []), ...(GUIDE_TECH[g.slug] ?? [])].join(' ')
}

/**
 * Folds Arabic spelling variants so a search matches however it is typed:
 * hamza forms of alef → ا, ة → ه, ى → ي, tatweel and diacritics removed, lower-case Latin.
 */
export function normalizeGuideSearch(text: string): string {
  return text
    .toLowerCase()
    .replace(/[ً-ٰٟـ]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim()
}

const NORM_GROUPS = GUIDE_SYNONYM_GROUPS.map((grp) => grp.map(normalizeGuideSearch))

/** Alternatives for one typed word: the word itself plus every member of a synonym group it appears in. */
function alternatives(word: string): string[] {
  const out = new Set([word])
  for (const grp of NORM_GROUPS) {
    if (grp.some((m) => m === word || m.includes(word) || (word.length > 3 && word.includes(m)))) for (const m of grp) out.add(m)
  }
  return [...out]
}

/** Query words (normalised), each with its synonym alternatives. */
function queryTerms(query: string): string[][] {
  return normalizeGuideSearch(query).split(' ').filter(Boolean).map(alternatives)
}

/** Guides whose search text contains every word of the query (or one of its synonyms). Empty query → []. */
export function searchGuides(guides: MaintenanceGuide[], query: string): MaintenanceGuide[] {
  const terms = queryTerms(query)
  if (!terms.length) return []
  const scored: { g: MaintenanceGuide; score: number }[] = []
  for (const g of guides) {
    const hay = normalizeGuideSearch(guideSearchText(g))
    const title = normalizeGuideSearch(g.titleAr)
    if (!terms.every((alts) => alts.some((a) => hay.includes(a)))) continue
    // Title hits first, then symptom guides (what people search by), then the rest in registry order.
    let score = 0
    if (terms.every((alts) => alts.some((a) => title.includes(a)))) score += 4
    // What the reader typed, as a headline term of the guide (a symptom or an everyday synonym), outranks a mention in the causes.
    const q = GUIDE_QUICK[g.slug]
    const headline = normalizeGuideSearch([...g.symptoms, ...g.keywords, ...(q?.synonyms ?? [])].join(' '))
    if (terms.every((alts) => headline.includes(alts[0]))) score += 6
    if (g.category === 'symptom') score += 2
    scored.push({ g, score })
  }
  return scored.sort((a, b) => b.score - a.score).map((x) => x.g)
}

/** Same matching as searchGuides on an already-built search text (the website hub lists slim guide objects). */
export function textMatchesQuery(searchText: string, query: string): boolean {
  const terms = queryTerms(query)
  if (!terms.length) return true
  const hay = normalizeGuideSearch(searchText)
  return terms.every((alts) => alts.some((a) => hay.includes(a)))
}

/** Why a guide matched: the first symptom/synonym/keyword containing a query word (for a one-line hint under the title). */
export function matchReason(g: MaintenanceGuide, query: string): string | null {
  const terms = queryTerms(query)
  if (!terms.length) return null
  const q = GUIDE_QUICK[g.slug]
  const pool = [...g.symptoms, ...(q?.synonyms ?? []), ...g.keywords]
  const hit = pool.find((p) => {
    const n = normalizeGuideSearch(p)
    return terms.some((alts) => alts.some((a) => n.includes(a)))
  })
  return hit ?? null
}

/** Text split into words; `hit` marks words that match a query word (or synonym). For result highlighting. */
export function highlightParts(text: string, query: string): { text: string; hit: boolean }[] {
  const terms = queryTerms(query).flat()
  if (!terms.length) return [{ text, hit: false }]
  return text.split(/(\s+)/).filter((w) => w.length > 0).map((w) => {
    const n = normalizeGuideSearch(w)
    return { text: w, hit: n.length > 1 && terms.some((t) => n.includes(t)) }
  })
}

/** Chip order for «اختار المجال». */
export const GUIDE_TOPIC_ORDER: GuideTopic[] = ['safety', 'doors', 'control', 'power', 'machine', 'general']

export function guideTopic(g: MaintenanceGuide): GuideTopic {
  return GUIDE_QUICK[g.slug]?.topic ?? 'general'
}

export function guideAudience(g: MaintenanceGuide): GuideAudience {
  return GUIDE_QUICK[g.slug]?.audience ?? 'both'
}

export type GuideFilter = { topic?: GuideTopic | null; audience?: 'owner' | 'technician' | null }

/** Topic and audience filters; «owner» also keeps guides for both, «technician» keeps all (a technician reads everything). */
export function filterGuides(guides: MaintenanceGuide[], f: GuideFilter): MaintenanceGuide[] {
  return guides.filter((g) => {
    if (f.topic && guideTopic(g) !== f.topic) return false
    if (f.audience === 'owner' && guideAudience(g) === 'technician') return false
    return true
  })
}
