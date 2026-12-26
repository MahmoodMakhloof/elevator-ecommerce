/**
 * Curated category taxonomy and a rule-based classifier.
 *
 * The crawled tree (`category-tree.json`) mirrors egylifts' own OpenCart menu: some
 * branches are too coarse (contactors and breakers share one node), some products are
 * mis-filed, and 165 sit uncategorised. This module discards that tree and defines a
 * clean bilingual one, then classifies every product by its Arabic name so the result
 * is consistent regardless of where the source filed it.
 *
 * `classify` returns a leaf slug or `null`. A `null` is a REPORTED failure, not a
 * silent "uncategorized" bucket, so a product the rules do not cover fails the build
 * instead of vanishing into a junk drawer.
 *
 * These are the shelves products are first filed on. The store's own division, by the parts of the lift, comes after them:
 * backend/prisma/catalogue-by-part.ts renames, moves and splits these at the end of the load (docs/CATALOGUE.md).
 */
import { normalizeArabic, normalizeDigits } from './lexicon'

export interface TaxonomyNode {
  slug: string
  name: string
  nameAr: string
  parentSlug: string
  order: number
}

/** Level-1 roots, in storefront display order. */
const ROOTS: Array<Omit<TaxonomyNode, 'parentSlug'>> = [
  { slug: 'doors', name: 'Doors', nameAr: 'الأبواب', order: 1 },
  { slug: 'rails-and-frame', name: 'Guide Rails & Frame', nameAr: 'الدلائل والهيكل', order: 2 },
  { slug: 'machines-and-traction', name: 'Machines & Traction', nameAr: 'الماكينات والجر', order: 3 },
  { slug: 'control-systems', name: 'Control Systems', nameAr: 'أنظمة التحكم', order: 4 },
  { slug: 'electrical-components', name: 'Electrical Components', nameAr: 'المكونات الكهربائية', order: 5 },
  { slug: 'safety-components', name: 'Safety Components', nameAr: 'مكونات الأمان', order: 6 },
  { slug: 'cables-and-wiring', name: 'Cables & Wiring', nameAr: 'الكابلات والأسلاك', order: 7 },
  { slug: 'cabins-and-fixtures', name: 'Cabins & Fixtures', nameAr: 'الكبائن والتجهيزات', order: 8 },
  { slug: 'home-lifts', name: 'Home Lifts', nameAr: 'المصاعد المنزلية', order: 9 },
]

/** Level-2 leaves. `parent` is a root slug above. */
const LEAVES: Array<{ slug: string; name: string; nameAr: string; parent: string }> = [
  // doors
  { slug: 'semi-automatic-doors', name: 'Semi-Automatic Doors', nameAr: 'أبواب نصف أوتوماتيك', parent: 'doors' },
  { slug: 'automatic-doors', name: 'Automatic Doors', nameAr: 'أبواب أوتوماتيك', parent: 'doors' },
  { slug: 'folding-doors', name: 'Folding Doors', nameAr: 'أبواب فولدنج', parent: 'doors' },
  { slug: 'door-locks-and-cams', name: 'Door Locks & Cams', nameAr: 'كوالين وكامات الأبواب', parent: 'doors' },
  { slug: 'door-parts', name: 'Door Parts & Accessories', nameAr: 'قطع غيار وملحقات الأبواب', parent: 'doors' },
  // rails and frame
  { slug: 'guide-rails', name: 'Guide Rails', nameAr: 'الدلائل', parent: 'rails-and-frame' },
  { slug: 'rail-brackets-and-fishplates', name: 'Rail Brackets & Fishplates', nameAr: 'سبورتينات وفلانشات', parent: 'rails-and-frame' },
  { slug: 'guide-shoes-and-liners', name: 'Guide Shoes & Liners', nameAr: 'كراسي الحركة وحشواتها', parent: 'rails-and-frame' },
  { slug: 'counterweight-parts', name: 'Counterweight Parts', nameAr: 'قطع غيار التقل', parent: 'rails-and-frame' },
  { slug: 'bolts-beams-and-fixings', name: 'Bolts, Beams & Fixings', nameAr: 'مسامير وكمرات ومثبتات', parent: 'rails-and-frame' },
  // machines and traction
  { slug: 'geared-machines', name: 'Geared Machines', nameAr: 'ماكينات جير', parent: 'machines-and-traction' },
  { slug: 'gearless-machines', name: 'Gearless Machines', nameAr: 'ماكينات جيرلس', parent: 'machines-and-traction' },
  { slug: 'sheaves-and-pulleys', name: 'Sheaves & Pulleys', nameAr: 'طارات وبكر', parent: 'machines-and-traction' },
  { slug: 'steel-wire-ropes', name: 'Steel Wire Ropes', nameAr: 'حبال صلب', parent: 'machines-and-traction' },
  { slug: 'rope-attachments', name: 'Rope Attachments', nameAr: 'شدادات وكلبسات الحبال', parent: 'machines-and-traction' },
  { slug: 'hydraulic-units', name: 'Hydraulic Units', nameAr: 'وحدات هيدروليك', parent: 'machines-and-traction' },
  { slug: 'oils-and-lubricants', name: 'Oils & Lubricants', nameAr: 'زيوت وشحوم', parent: 'machines-and-traction' },
  // control systems
  { slug: 'control-panels', name: 'Control Panels', nameAr: 'لوحات كنترول', parent: 'control-systems' },
  { slug: 'control-cards', name: 'Control Cards', nameAr: 'كروت تحكم', parent: 'control-systems' },
  { slug: 'emergency-rescue-devices', name: 'Emergency Rescue Devices', nameAr: 'أجهزة الإنقاذ والطوارئ', parent: 'control-systems' },
  { slug: 'inverters-and-drives', name: 'Inverters & Drives', nameAr: 'إنفرترات ومغيرات سرعة', parent: 'control-systems' },
  // electrical components
  { slug: 'contactors', name: 'Contactors', nameAr: 'كونتاكتورات', parent: 'electrical-components' },
  { slug: 'circuit-breakers', name: 'Circuit Breakers', nameAr: 'قواطع تيار', parent: 'electrical-components' },
  { slug: 'relays', name: 'Relays', nameAr: 'ريليهات', parent: 'electrical-components' },
  { slug: 'overload-relays', name: 'Overload Relays', nameAr: 'أوفرلود حراري', parent: 'electrical-components' },
  { slug: 'transformers-and-chargers', name: 'Transformers & Chargers', nameAr: 'محولات وشواحن', parent: 'electrical-components' },
  { slug: 'batteries', name: 'Batteries', nameAr: 'بطاريات', parent: 'electrical-components' },
  // safety components
  { slug: 'governors-and-safety-gear', name: 'Governors & Safety Gear', nameAr: 'منظمات سرعة وبراشوت', parent: 'safety-components' },
  { slug: 'photocells-and-light-curtains', name: 'Photocells & Light Curtains', nameAr: 'فوتوسيل وستائر ضوئية', parent: 'safety-components' },
  { slug: 'limit-switches', name: 'Limit Switches', nameAr: 'نهايات مشوار', parent: 'safety-components' },
  { slug: 'magnetic-switches', name: 'Magnetic Switches', nameAr: 'مفاتيح مغناطيسية', parent: 'safety-components' },
  // cables and wiring
  { slug: 'travelling-cables', name: 'Travelling Cables', nameAr: 'كابلات مرنة', parent: 'cables-and-wiring' },
  { slug: 'wires-and-rolls', name: 'Wires & Rolls', nameAr: 'أسلاك ولفات', parent: 'cables-and-wiring' },
  { slug: 'terminals-and-trunking', name: 'Terminals & Trunking', nameAr: 'روزتات وترنكات', parent: 'cables-and-wiring' },
  // cabins and fixtures
  { slug: 'passenger-cabins', name: 'Passenger Cabins', nameAr: 'كبائن ركاب', parent: 'cabins-and-fixtures' },
  { slug: 'decorative-cabins', name: 'Decorative Cabins', nameAr: 'كبائن ديكورية', parent: 'cabins-and-fixtures' },
  { slug: 'panoramic-cabins', name: 'Panoramic Cabins', nameAr: 'كبائن بانوراما', parent: 'cabins-and-fixtures' },
  { slug: 'freight-cabins', name: 'Freight Cabins', nameAr: 'كبائن بضائع', parent: 'cabins-and-fixtures' },
  { slug: 'cabin-flooring', name: 'Cabin Flooring', nameAr: 'أرضيات الكابينة', parent: 'cabins-and-fixtures' },
  { slug: 'call-stations-and-cops', name: 'Call Stations & COPs', nameAr: 'بوتونيرات ولوحات طلبات', parent: 'cabins-and-fixtures' },
  { slug: 'push-buttons-and-indicators', name: 'Push Buttons & Indicators', nameAr: 'أزرار ومبينات', parent: 'cabins-and-fixtures' },
  { slug: 'access-control', name: 'Access Control', nameAr: 'أنظمة تحكم بالدخول', parent: 'cabins-and-fixtures' },
  { slug: 'cabin-accessories', name: 'Cabin Accessories', nameAr: 'ملحقات الكابينة', parent: 'cabins-and-fixtures' },
]

export const TAXONOMY: TaxonomyNode[] = [
  ...ROOTS.map((r) => ({ ...r, parentSlug: '' })),
  ...LEAVES.map((l, i) => ({ slug: l.slug, name: l.name, nameAr: l.nameAr, parentSlug: l.parent, order: i + 1 })),
]

const LEAF_SLUGS = new Set(LEAVES.map((l) => l.slug))
/** `home-lifts` is a root that also holds products directly, so it is a valid target. */
LEAF_SLUGS.add('home-lifts')

export const isLeafSlug = (slug: string): boolean => LEAF_SLUGS.has(slug)

/** Normalised-substring test, so callers write rules in plain Arabic. */
const has = (haystack: string, needle: string): boolean =>
  haystack.includes(normalizeArabic(normalizeDigits(needle)))
const hasAny = (haystack: string, needles: string[]): boolean => needles.some((n) => has(haystack, n))

/**
 * Ordered rules: the FIRST predicate that matches wins, so specific cases precede
 * general ones (door parts before "any door"; magnets before "any cabin fitting").
 * Each rule is `[predicate, leafSlug]`.
 */
/**
 * True when a name denotes the traction machine itself rather than gear that merely
 * cites one. Control panels, cards and fixings all name the machine they serve.
 */
const isMachine = (n: string): boolean =>
  (has(n, 'ماكينه') || has(n, 'حصان') || has(n, 'كيلو وات') || has(n, 'vvvf')) &&
  !hasAny(n, ['كنترول', 'لوحه', 'كارت', 'مسمار'])

type Rule = [(n: string) => boolean, string]
const RULES: Rule[] = [
  // --- home lifts & stair lifts (whole products) -------------------------
  [(n) => hasAny(n, ['المصعد المنزلي', 'مصاعد منزليه', 'pollock', 'stiltz', 'ستيلتز', 'pve', 'stair-lift', 'كرسي درج سلم']), 'home-lifts'],

  // --- door parts & accessories (before the broad "door" rules) ----------
  [(n) => hasAny(n, ['تجليد', 'طقم شوز', 'شوز', 'ركبه باب', 'شداد باب', 'مقبض', 'طقم باب', 'كامه باب', 'كونتاكت عتبه']), 'door-parts'],
  // "طلمبة" here is always a semi-auto door closer pump (hydraulic pumps use "مضخة").
  [(n) => has(n, 'طلمبه'), 'door-parts'],
  // --- door locks & cams -------------------------------------------------
  // "كام" is deliberately absent: it is a prefix of "كامل"/"كاملة" (complete), which
  // appears on guide-rail and governor listings.
  [(n) => hasAny(n, ['كالون', 'كوالين', 'شوكه كالون', 'كامه']), 'door-locks-and-cams'],
  // --- doors by mechanism ------------------------------------------------
  [(n) => has(n, 'فولدنج'), 'folding-doors'],
  [(n) => has(n, 'باب') && hasAny(n, ['اتوماتيك', 'اوتوماتيك']) && !has(n, 'نصف'), 'automatic-doors'],
  // Automatic-door makers and centre-opening, which only exists on automatic doors —
  // these listings often omit the word "أوتوماتيك" entirely.
  [(n) => has(n, 'باب') && hasAny(n, ['سيلكم', 'سيلكوم', 'سيليكم', 'selcom', 'فيرميتور', 'فيرماتور', 'هاس', 'has', 'سنتر', 'sanel', 'wittur', 'بريزما']), 'automatic-doors'],
  [(n) => has(n, 'باب'), 'semi-automatic-doors'],

  // --- rope attachments (before ropes) -----------------------------------
  // "بردليوني" is deliberately absent: it names a guide-shoe type as well as a hitch,
  // and "كرسي بردليوني" is a guide shoe.
  // A machine sold as a bundle lists its tensioners and clamps; it is still a machine.
  [(n) => hasAny(n, ['شداد', 'كلبس', 'وشداد', 'بندليوني']) && !isMachine(n), 'rope-attachments'],
  // --- sheaves & pulleys (before ropes: a sheave is sized in ropes) -------
  // A governor sheave ("طارة براشوت") is safety gear, handled further down.
  [(n) => hasAny(n, ['طاره', 'كاوتش ماكينه']) && !has(n, 'براشوت'), 'sheaves-and-pulleys'],
  // --- steel ropes -------------------------------------------------------
  // A machine listing states its rope count ("سيكور 10.9 حصان - 4 حبل"); that is a
  // machine, so power ratings veto the rope rule.
  [(n) => (hasAny(n, ['حبل صلب', 'حبل براشوت', 'حبال براشوت', 'حبل ايطالي', 'تيش'])
    || (has(n, 'حبل') && !has(n, 'كابل'))) && !hasAny(n, ['حصان', 'كيلو وات', 'ماكينه']), 'steel-wire-ropes'],
  // --- oils & lubricants (before hydraulic: "زيت هيدروليك" is an oil) ----
  [(n) => hasAny(n, ['زيت', 'مزيته']), 'oils-and-lubricants'],
  // --- hydraulic ---------------------------------------------------------
  // A hydraulic *controller* is a control panel, so panels are excluded here.
  [(n) => hasAny(n, ['هيدروليك', 'مضخه', 'بفر', 'بستم', 'خرطوم']) && !hasAny(n, ['كنترول', 'لوحه']), 'hydraulic-units'],
  // --- machines ----------------------------------------------------------
  // Controllers and cards name the machine they drive ("كنترول جيرلس - ... ماكينة
  // 19.8 كيلو") and are control gear, not machines; "مسمار ماكينة" is a bolt. Both
  // machine rules share this veto.
  [(n) => isMachine(n) && hasAny(n, ['جيرلس', 'جيرليس', 'gearless', 'zhiel', 'akis', 'اكيس']), 'gearless-machines'],
  [(n) => isMachine(n) && (has(n, 'ماكينه') || hasAny(n, ['سيكور', 'مونتنار', 'تيسن', 'شندلر', 'البرتو', 'ساسي', 'جيم', 'gem', 'بريمو', 'فاير', 'ايكر', 'اكيش', 'استيس', 'lince', 'سرعتان', 'سرعتين', 'سرعه واحده'])), 'geared-machines'],

  // --- guide rails & frame -----------------------------------------------
  // Rails precede brackets: a rail set is often listed as "دليل ... مع السبورتينة
  // والفلنشة", and it is a rail, not a bracket.
  [(n) => has(n, 'دليل') || has(n, 'دلائل'), 'guide-rails'],
  // Cantilever brackets and bracket plates fix rails to the shaft wall on both the car
  // and counterweight sides, so they belong with the other rail fixings.
  [(n) => hasAny(n, ['سبورتينه', 'سبورتينا', 'فلنشه', 'فلانشه', 'كابولي', 'بالته']), 'rail-brackets-and-fishplates'],
  [(n) => has(n, 'كرسي') || has(n, 'حشو'), 'guide-shoes-and-liners'],
  [(n) => hasAny(n, ['زهر', 'كيلو تقل', 'تقل']), 'counterweight-parts'],
  // "سوستة بئر" is a pit buffer, handled by the safety rules below, not a spring washer.
  [(n) => hasAny(n, ['مسمار', 'مسامير', 'صواميل', 'كمر', 'زاويه', 'سوسته', 'خيط', 'كيلو بلدي']) && !has(n, 'بئر'), 'bolts-beams-and-fixings'],

  // --- safety (magnets & governors before cabin/electrical) --------------
  [(n) => hasAny(n, ['منظم سرعه', 'براشوت', 'حاكم']), 'governors-and-safety-gear'],
  [(n) => hasAny(n, ['سوسته بئر', 'عتب امان', 'عتبه']), 'governors-and-safety-gear'],
  [(n) => hasAny(n, ['فوتوسيل', 'ستاره']), 'photocells-and-light-curtains'],
  [(n) => hasAny(n, ['نهايات مشوار', 'ليميت سويتش', 'نهايه']), 'limit-switches'],
  [(n) => has(n, 'مغناطيس'), 'magnetic-switches'],

  // --- control systems ---------------------------------------------------
  // A control panel that merely offers an emergency option stays a control panel.
  [(n) => has(n, 'طوارئ') && hasAny(n, ['كنترول', 'كاس', 'جهاز']) && !has(n, 'لوحه كنترول'), 'emergency-rescue-devices'],
  [(n) => hasAny(n, ['لوحه كنترول', 'لوحه تحكم', 'لوحه صيانه', 'كنترول', 'علبه صيانه', 'ديفاتوري', 'الموفره', 'مهمات مرحله كهرباء']), 'control-panels'],
  [(n) => hasAny(n, ['كارت', 'كارته', 'بريدج', 'كروت']), 'control-cards'],
  [(n) => hasAny(n, ['انفرتر', 'مغيرات سرعه', 'vvvf', 'ifind', 'invt']), 'inverters-and-drives'],

  // --- electrical components ---------------------------------------------
  [(n) => hasAny(n, ['كونتاكتور', 'نقط مساعد']), 'contactors'],
  [(n) => hasAny(n, ['قاطع تيار', 'قاطع', 'مفتاح سيمنز']), 'circuit-breakers'],
  [(n) => hasAny(n, ['اوفرلود', 'سكينه حراري']), 'overload-relays'],
  [(n) => hasAny(n, ['ريلاي', 'ريليه', 'ريلية']), 'relays'],
  [(n) => has(n, 'بطاريه'), 'batteries'],
  [(n) => hasAny(n, ['شاحن', 'ترانس', 'محول', 'مصحح فازات', 'جهاز تصحيح', 'ups', 'وحده ups', 'ادابتور']), 'transformers-and-chargers'],

  // --- cables & wiring ---------------------------------------------------
  [(n) => hasAny(n, ['كابل مرن', 'كابل', 'حامل كابل', 'كيس حزام']), 'travelling-cables'],
  // "سلك" is a substring of "لاسلكي" (wireless), which is an access-control product.
  [(n) => hasAny(n, ['لفه سلك', 'سلك']) && !hasAny(n, ['لاسلكي', 'ريموت']), 'wires-and-rolls'],
  [(n) => hasAny(n, ['روزته', 'ترنك', 'شريط عازل', 'باره']), 'terminals-and-trunking'],

  // --- cabins & fixtures -------------------------------------------------
  [(n) => has(n, 'ارضيه'), 'cabin-flooring'],
  [(n) => has(n, 'كابينه') && has(n, 'ركاب'), 'passenger-cabins'],
  [(n) => has(n, 'كابينه') && has(n, 'بانوراما'), 'panoramic-cabins'],
  [(n) => has(n, 'كابينه') && hasAny(n, ['بضاعه', 'بضائع']), 'freight-cabins'],
  [(n) => has(n, 'كابينه') && has(n, 'ديكوري'), 'decorative-cabins'],
  [(n) => hasAny(n, ['بوتونيره', 'علبه طلبات', 'طلب لطش', 'طلب المتحده', 'طلب ستار', 'طلب ارضي']), 'call-stations-and-cops'],
  [(n) => hasAny(n, ['زرار', 'زر ', 'مبين', 'مفتاح طوارئ', 'ضاغط توقف', 'ستوب بير']), 'push-buttons-and-indicators'],
  [(n) => hasAny(n, ['اكسس', 'باسوورد', 'ميداليه', 'شفره', 'ريموت', 'وايرليس']), 'access-control'],
  [(n) => hasAny(n, ['مروحه', 'جونج', 'سارينه', 'جرس', 'انتركم', 'حموله', 'بيزاتو', 'شاحن كابينه']), 'cabin-accessories'],
]

/**
 * Returns the leaf slug for a product's Arabic name, or `null` if no rule applies.
 * A `null` is surfaced by the curate stage so the rule set can be extended — nothing
 * is silently dumped into an "uncategorized" bucket.
 */
export const classify = (nameAr: string): string | null => {
  const n = normalizeArabic(normalizeDigits(nameAr))
  for (const [predicate, slug] of RULES) {
    if (predicate(n)) return slug
  }
  return null
}
