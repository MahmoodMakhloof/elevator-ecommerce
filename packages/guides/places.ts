// Where each part lives in the lift: the map of the guide. The keys are the close-ups of the elevator model
// (tools/guide-models/parts/elevator.py), and every `node` is a piece of it. Pure data, no React/DOM.

export const PLACE_KEYS = ['machine-room', 'panel', 'shaft', 'car', 'landing', 'pit'] as const
export type PlaceKey = (typeof PLACE_KEYS)[number]

export type GuidePlace = {
  key: PlaceKey
  nameAr: string
  textAr: string
  /** The piece its label points at on the whole lift, and the side of the picture the label sits on. */
  pin: string
  side: 'left' | 'right'
  parts: { slug: string; node: string }[]
}

export const GUIDE_PLACES: GuidePlace[] = [
  {
    key: 'machine-room', nameAr: 'غرفة الماكينة', textAr: 'ما يحرك الكابينة وما يوقفها.', pin: 'motor', side: 'left',
    parts: [
      { slug: 'محرك-المصعد', node: 'motor' },
      { slug: 'فرامل-المصعد', node: 'brake' },
      { slug: 'الجير-بوكس', node: 'gearbox' },
      { slug: 'حبال-المصعد', node: 'rope' },
      { slug: 'منظم-السرعة', node: 'governor' },
    ],
  },
  {
    key: 'panel', nameAr: 'لوحة التحكم', textAr: 'ما يقرر ويحمي.', pin: 'panel', side: 'right',
    parts: [
      { slug: 'كارتة-التشغيل', node: 'card' },
      { slug: 'الانفرتر', node: 'inverter' },
      { slug: 'الكونتاكتور', node: 'contactor' },
      { slug: 'الريلاي', node: 'relay' },
      { slug: 'قاطع-التيار', node: 'breaker' },
      { slug: 'الفاز-سيكونز', node: 'phase' },
      { slug: 'الأوفرلود', node: 'overload' },
      { slug: 'المحول', node: 'transformer' },
      { slug: 'البريدج', node: 'bridge' },
      { slug: 'دوائر-الجهد', node: 'terminals' },
    ],
  },
  {
    key: 'shaft', nameAr: 'البئر', textAr: 'الطريق الذي تتحرك فيه الكابينة.', pin: 'weight', side: 'right',
    parts: [
      { slug: 'حساسات-المصعد', node: 'limit_t' },
      { slug: 'ثقل-الموازنة', node: 'weight' },
      { slug: 'دلائل-المصعد', node: 'rail_r' },
    ],
  },
  {
    key: 'car', nameAr: 'الكابينة', textAr: 'ما يراه الراكب وما تحته.', pin: 'cabin', side: 'right',
    parts: [
      { slug: 'لوحة-الطلبات', node: 'cop' },
      { slug: 'أبواب-المصعد', node: 'operator' },
      { slug: 'الكامة', node: 'cam' },
      { slug: 'باراشوت-المصعد', node: 'safety_r' },
    ],
  },
  {
    key: 'landing', nameAr: 'باب الدور', textAr: 'الباب من ناحية البئر، حيث الكالون.', pin: 'door_2', side: 'left',
    parts: [
      { slug: 'أقفال-الأبواب', node: 'lock_2' },
      { slug: 'أبواب-المصعد', node: 'door_2' },
    ],
  },
  {
    key: 'pit', nameAr: 'الحفرة', textAr: 'آخر خط أمان، ومكان عمل يحتاج حذرًا.', pin: 'buffer_2', side: 'right',
    parts: [{ slug: 'حفرة-المصعد', node: 'buffer_2' }],
  },
]

/** Where a guide's subject sits: the close-up of the lift to show, and the piece on it to point at. */
export function spotOn(slug: string): { place: GuidePlace; node: string } | undefined {
  for (const place of GUIDE_PLACES) for (const x of place.parts) if (x.slug === slug) return { place, node: x.node }
}

/** The part's place: the first one that lists it. */
export const placeOf = (slug: string): GuidePlace | undefined => GUIDE_PLACES.find((p) => p.parts.some((x) => x.slug === slug))

/** Pieces of the lift that belong to a part without being the one its label points at: tapping them opens the same guide. */
const ALSO: Record<string, string> = {
  bed: 'محرك-المصعد', sheave: 'حبال-المصعد', deflector: 'حبال-المصعد', rope_a: 'حبال-المصعد', rope_b: 'حبال-المصعد',
  govbase: 'منظم-السرعة', govswitch: 'منظم-السرعة', govrope: 'منظم-السرعة', tension: 'منظم-السرعة', tensionarm: 'منظم-السرعة',
  limit_b: 'حساسات-المصعد', magnet_1: 'حساسات-المصعد', magnet_2: 'حساسات-المصعد', tape: 'حساسات-المصعد', sensor: 'حساسات-المصعد', ramp: 'حساسات-المصعد',
  rail_l: 'دلائل-المصعد', rail_c: 'دلائل-المصعد', shoe: 'دلائل-المصعد',
  call_1: 'لوحة-الطلبات', call_2: 'لوحة-الطلبات', cardoor_l: 'أبواب-المصعد', cardoor_r: 'أبواب-المصعد',
  door_1: 'أبواب-المصعد', door_1l: 'أبواب-المصعد', door_1r: 'أبواب-المصعد', door_2l: 'أبواب-المصعد', door_2r: 'أبواب-المصعد', lock_1: 'أقفال-الأبواب',
  safety_l: 'باراشوت-المصعد', safetybar: 'باراشوت-المصعد',
  buffer_1: 'حفرة-المصعد', buffer_3: 'حفرة-المصعد', pitstop: 'حفرة-المصعد', ladder: 'حفرة-المصعد', pitlight: 'حفرة-المصعد',
}

/** The part a tapped piece belongs to, and where it lives. */
export function partAt(node: string): { slug: string; place: PlaceKey } | undefined {
  for (const p of GUIDE_PLACES) for (const x of p.parts) if (x.node === node) return { slug: x.slug, place: p.key }
  const slug = ALSO[node]
  return slug ? { slug, place: placeOf(slug)!.key } : undefined
}

/** Where each part of the maintenance visit happens, and what each of its checks is about (tech.ts, VISIT_CHECKLIST). */
export const VISIT_PLACES: Record<string, { place: PlaceKey; nodes: (string | null)[] }> = {
  machine: { place: 'machine-room', nodes: ['brake', 'gearbox', 'sheave', 'governor', 'panel'] },
  top: { place: 'shaft', nodes: ['roofstop', 'rope_a', 'rail_r', 'weight', 'limit_t', 'cable_w'] },
  doors: { place: 'landing', nodes: ['lock_2', 'door_2', 'door_2l', 'cardoor_l'] },
  cabin: { place: 'car', nodes: ['cop', 'cabin', 'cop', 'cabin', 'magnet_1'] },
  pit: { place: 'pit', nodes: ['pitstop', 'floor', 'buffer_2', 'tension', 'buffer_3'] },
}

/** Reading order through the whole lift, for «السابق» and «التالي». */
export const PART_ORDER: string[] = [...new Set(GUIDE_PLACES.flatMap((p) => p.parts.map((x) => x.slug)))].concat('المصعد-الهيدروليك')

export function neighbours(slug: string): { prev?: string; next?: string } {
  const i = PART_ORDER.indexOf(slug)
  return i < 0 ? {} : { prev: PART_ORDER[i - 1], next: PART_ORDER[i + 1] }
}
