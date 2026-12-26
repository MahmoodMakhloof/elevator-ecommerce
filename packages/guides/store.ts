// The guide that explains a part sold in the store: how it works, and how to know it is the one to blame. From the
// product's first words, which say what it is on any shelf, else from its shelf (category slug). Pure data, no React/DOM.
import { normalizeGuideSearch } from './hub'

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

/** Shelves that hold one kind of part. A mixed shelf is not here: its products go by their names. */
const SHELVES: Record<string, string> = {
  'geared-machines': 'الجير-بوكس',
  'gearless-machines': 'محرك-المصعد',
  'sheaves-and-pulleys': 'الجير-بوكس',
  'steel-wire-ropes': 'حبال-المصعد',
  'rope-attachments': 'حبال-المصعد',
  'governors-and-safety-gear': 'منظم-السرعة',
  'hydraulic-units': 'المصعد-الهيدروليك',
  'control-panels': 'دوائر-الجهد',
  'control-cards': 'كارتة-التشغيل',
  'inverters-and-drives': 'الانفرتر',
  contactors: 'الكونتاكتور',
  'circuit-breakers': 'قاطع-التيار',
  relays: 'الريلاي',
  'overload-relays': 'الأوفرلود',
  'limit-switches': 'حساسات-المصعد',
  'magnetic-switches': 'حساسات-المصعد',
  'photocells-and-light-curtains': 'أبواب-المصعد',
  doors: 'أبواب-المصعد',
  'automatic-doors': 'أبواب-المصعد',
  'semi-automatic-doors': 'أبواب-المصعد',
  'folding-doors': 'أبواب-المصعد',
  'door-parts': 'أبواب-المصعد',
  'door-locks-and-cams': 'أقفال-الأبواب',
  'guide-rails': 'دلائل-المصعد',
  'rail-brackets-and-fishplates': 'دلائل-المصعد',
  'guide-shoes-and-liners': 'دلائل-المصعد',
  'counterweight-parts': 'ثقل-الموازنة',
  'call-stations-and-cops': 'لوحة-الطلبات',
  'push-buttons-and-indicators': 'لوحة-الطلبات',
}

export function guideForItem(name: string, shelf?: string | null): string | undefined {
  const head = normalizeGuideSearch(name).split(' ').slice(0, 3).join(' ')
  const named = NAMES.find(([re]) => re.test(head))
  return (named ? named[1] : shelf ? SHELVES[shelf] : undefined) ?? undefined
}

export const STORE_GUIDES: string[] = [...new Set([...NAMES.flatMap((n) => n[1] ?? []), ...Object.values(SHELVES)])]
