// Hub data shared by the website (/guides) and the customer app (guides hub).
// Pure data and string helpers only: no React, DOM, Next or React Native.
import type { GuideCategory, MaintenanceGuide } from './types'

/** Symptoms people actually type, in the order they are most often searched. */
export const GUIDE_SYMPTOMS: { key: string; labelAr: string; slug: string }[] = [
  { key: 'notMoving', labelAr: 'المصعد لا يتحرك', slug: 'المصعد-لا-يتحرك' },
  { key: 'doorWontClose', labelAr: 'الباب لا يُغلق', slug: 'أبواب-المصعد-لا-تغلق' },
  { key: 'stuckBetween', labelAr: 'متوقف بين الدورين', slug: 'المصعد-يقف-بين-الأدوار' },
  { key: 'loudNoise', labelAr: 'صوت عالي', slug: 'المصعد-يصدر-صوت-عالي' },
  { key: 'vibration', labelAr: 'يهتز أثناء الحركة', slug: 'المصعد-يهتز' },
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
    textAr: 'من قراءة المخطط إلى كود الخطأ: اربط العَرَض بالقياس قبل تغيير أي قطعة.',
    slugs: ['دوائر-الجهد', 'كارتة-التشغيل', 'الانفرتر'],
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

/** Everything a reader may type to find a guide: title, part name (EN), keywords, symptoms. */
export function guideSearchText(g: MaintenanceGuide): string {
  return [g.titleAr, g.componentNameEn ?? '', ...g.keywords, ...g.symptoms].join(' ')
}

/**
 * Folds Arabic spelling variants so a search matches however it is typed:
 * hamza forms of alef → ا, ة → ه, ى → ي, tatweel and diacritics removed, lower-case Latin.
 */
export function normalizeGuideSearch(text: string): string {
  return text
    .toLowerCase()
    .replace(/[ً-ٰٟـ]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Guides whose search text contains every word of the query (normalised). Empty query → []. */
export function searchGuides(guides: MaintenanceGuide[], query: string): MaintenanceGuide[] {
  const words = normalizeGuideSearch(query).split(' ').filter(Boolean)
  if (!words.length) return []
  return guides.filter((g) => {
    const hay = normalizeGuideSearch(guideSearchText(g))
    return words.every((w) => hay.includes(w))
  })
}
