// Hub data shared by the website (/guides) and both apps.
// Pure data and string helpers only: no React, DOM, Next or React Native.
import type { MaintenanceGuide } from './types'
import { GUIDE_QUICK, GUIDE_SYNONYM_GROUPS, hasGenericOwnerAction } from './quick'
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

/** What a trapped rider reads first: on the hub in a line, on the entrapment guide in full, before any question about the lift. */
export const TRAPPED_NOW = {
  titleAr: 'محتجز داخل المصعد الآن؟',
  lineAr: 'اضغط زر الإنذار، وابتعد عن الأبواب، وانتظر الإنقاذ.',
  stepsAr: [
    'اضغط زر الإنذار أو الاتصال، أو اتصل من هاتفك بشركة الصيانة أو الطوارئ.',
    'أخبرهم بالعنوان وعدد الركاب وأي حالة صحية.',
    'ابتعد عن الباب، ولا تحاول فتحه أو الخروج بنفسك: قد تتحرك الكابينة.',
  ],
}

/** The parts a technician meets most, on the home screens; the hub has them all. */
export const HOME_PARTS = ['الانفرتر', 'كارتة-التشغيل', 'أقفال-الأبواب', 'فرامل-المصعد', 'أبواب-المصعد', 'الكونتاكتور', 'حساسات-المصعد', 'منظم-السرعة', 'محرك-المصعد', 'حبال-المصعد', 'الفاز-سيكونز', 'لوحة-الطلبات']

/** For whoever owns or rides the lift, not for work on it. */
export const OWNER_SLUGS = [GUIDE_ENTRAPMENT_SLUG, 'إرشادات-استخدام-المصعد', 'اشتراطات-الصيانة']

/** What whoever owns the lift reads on a guide: the quick checks, then the guide's own advice where it adds to them. */
export function ownerAdvice(g: MaintenanceGuide): string[] {
  const q = GUIDE_QUICK[g.slug]
  if (!q) return g.ownerActions
  // The entrapment guide opens with its first piece of advice, to the rider inside (TRAPPED_NOW).
  const own = hasGenericOwnerAction(g.ownerActions) ? [] : g.slug === GUIDE_ENTRAPMENT_SLUG ? g.ownerActions.slice(1) : g.ownerActions
  return [...q.ownerChecks, ...own]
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

/** Same matching as searchGuides on an already-built search text (the website's search holds slim guide objects). */
export function textMatchesQuery(searchText: string, query: string): boolean {
  const terms = queryTerms(query)
  if (!terms.length) return true
  const hay = normalizeGuideSearch(searchText)
  return terms.every((alts) => alts.some((a) => hay.includes(a)))
}
