// The guide that explains a part sold in the store: how it works, and how to know it is the one to blame. From the
// product's first words, which say what it is on any shelf, else from its shelf (category slug). Pure data, no React/DOM.
import { normalizeGuideSearch } from './hub'
import { STORE_PLACES, guideOfShelf } from './shelves'

/** Written as normalizeGuideSearch folds them (ا for أ, ه for ة, ي for ئ); the first that matches wins. null: no lesson teaches it,
 *  whatever its shelf says. Checked against the names in the live store. */
const NAMES: [RegExp, string | null][] = [
  [/اكسس|باسوورد|^علبه صيانه|^عتب امان|^كاوتش ماكينه/, null],
  [/^(كارته?|كامه) باب (اوتوماتيك|فيرماتور|سيلكوم)/, 'أبواب-المصعد'],
  [/بريدج/, 'البريدج'],
  [/سقوط (فاز|او)|تصحيح اوجه|مصحح فاز|فاز سي|فازسي|حمايه فازات|مراقب فازات/, 'الفاز-سيكونز'],
  [/كامه|كامات|موبينه/, 'الكامة'],
  [/كالون|شوكه/, 'أقفال-الأبواب'],
  [/باراشوت/, 'باراشوت-المصعد'],
  [/منظم سرعه|جفرنر/, 'منظم-السرعة'],
  [/كونتاكتور/, 'الكونتاكتور'],
  [/اوفرلود|اوفر لود/, 'الأوفرلود'],
  [/ريلاي/, 'الريلاي'],
  [/^كارت/, 'كارتة-التشغيل'],
  [/انفرتر/, 'الانفرتر'],
  [/^(محول|ترانس)/, 'المحول'],
  [/^قاطع/, 'قاطع-التيار'],
  [/^(تيل |طقم )?(فرامل|فرمله)/, 'فرامل-المصعد'],
  [/صداد|^با?فر|^سوسته بير|^لوحه صيانه بير/, 'حفرة-المصعد'],
  [/^زيت هيدروليك/, 'المصعد-الهيدروليك'],
]

export function guideForItem(name: string, shelf?: string | null): string | undefined {
  const head = normalizeGuideSearch(name).split(' ').slice(0, 3).join(' ')
  const named = NAMES.find(([re]) => re.test(head))
  return (named ? named[1] : shelf ? guideOfShelf(shelf) : undefined) ?? undefined
}

export const STORE_GUIDES: string[] = [...new Set([...NAMES.flatMap((n) => n[1] ?? []), ...STORE_PLACES.flatMap((p) => p.shelves.flatMap((x) => x.guide ?? []))])]
