// دائرة الأمان as a chain of switches on the 3D lift, and the drill that teaches how to find the open one.
// The order here is a common one; the lift's own drawing always wins. Pure data and maths, no React/DOM.

export const CHAIN_GROUPS = ['stop', 'door', 'lock'] as const
export type ChainGroup = (typeof CHAIN_GROUPS)[number]

/** The three lamps most cards have for the chain. */
export const CHAIN_LAMPS: Record<ChainGroup, { nameAr: string; textAr: string }> = {
  stop: { nameAr: 'الاستوب', textAr: 'استوبات ونهايات ومنظم وباراشوت' },
  door: { nameAr: 'الباب', textAr: 'كونتاكتات غلق الأبواب' },
  lock: { nameAr: 'الكالون', textAr: 'كوالين الأدوار' },
}

export type ChainPoint = { node: string; group: ChainGroup; nameAr: string; whereAr: string; opensAr: string; slug?: string }

export const SAFETY_CHAIN: ChainPoint[] = [
  { node: 'roomstop', group: 'stop', nameAr: 'استوب غرفة الماكينة', whereAr: 'غرفة الماكينة', opensAr: 'ضغطه أحد ولم يُعده.' },
  { node: 'govswitch', group: 'stop', nameAr: 'سويتش منظم السرعة', whereAr: 'غرفة الماكينة', opensAr: 'زادت السرعة، أو لمسته يد أثناء العمل.', slug: 'منظم-السرعة' },
  { node: 'limit_t', group: 'stop', nameAr: 'النهاية القصوى العليا', whereAr: 'أعلى البئر', opensAr: 'تجاوزت الكابينة آخر دور علوي.', slug: 'حساسات-المصعد' },
  { node: 'roofstop', group: 'stop', nameAr: 'استوب سطح الكابينة', whereAr: 'سطح الكابينة', opensAr: 'تُرك مضغوطًا بعد الصيانة.' },
  { node: 'safetybar', group: 'stop', nameAr: 'سويتش الباراشوت', whereAr: 'أسفل الكابينة', opensAr: 'تحرك ذراع الباراشوت.', slug: 'باراشوت-المصعد' },
  { node: 'limit_b', group: 'stop', nameAr: 'النهاية القصوى السفلى', whereAr: 'أسفل البئر', opensAr: 'نزلت الكابينة أسفل الدور الأول.', slug: 'حساسات-المصعد' },
  { node: 'tensionarm', group: 'stop', nameAr: 'سويتش ارتخاء حبل المنظم', whereAr: 'الحفرة', opensAr: 'استطال الحبل فنزل ثقل الشد.', slug: 'منظم-السرعة' },
  { node: 'pitstop', group: 'stop', nameAr: 'استوب الحفرة', whereAr: 'الحفرة', opensAr: 'تُرك مضغوطًا بعد النزول إلى الحفرة.', slug: 'حفرة-المصعد' },
  { node: 'cardoor_r', group: 'door', nameAr: 'كونتاكت باب الكابينة', whereAr: 'الكابينة', opensAr: 'الباب لم يُغلق بالكامل، أو الكونتاكت بعيد.', slug: 'أبواب-المصعد' },
  { node: 'door_1', group: 'door', nameAr: 'كونتاكت باب الدور السفلي', whereAr: 'الدور السفلي', opensAr: 'الباب مفتوح أو يحتك.', slug: 'أبواب-المصعد' },
  { node: 'door_2', group: 'door', nameAr: 'كونتاكت باب الدور العلوي', whereAr: 'الدور العلوي', opensAr: 'الباب مفتوح أو يحتك.', slug: 'أبواب-المصعد' },
  { node: 'lock_1', group: 'lock', nameAr: 'كالون الدور السفلي', whereAr: 'الدور السفلي', opensAr: 'اللسان لم يدخل بالكامل.', slug: 'أقفال-الأبواب' },
  { node: 'lock_2', group: 'lock', nameAr: 'كالون الدور العلوي', whereAr: 'الدور العلوي', opensAr: 'اللسان لم يدخل بالكامل.', slug: 'أقفال-الأبواب' },
]

/** With the contact at `open` broken: does the voltage still reach the wire after point `at`? */
export const liveAfter = (open: number, at: number): boolean => at < open

/** What the card's lamps show: a group is lit when the voltage comes out of its last point. */
export function lampsFor(open: number): Record<ChainGroup, boolean> {
  const last = (g: ChainGroup) => SAFETY_CHAIN.map((p) => p.group).lastIndexOf(g)
  return { stop: liveAfter(open, last('stop')), door: liveAfter(open, last('door')), lock: liveAfter(open, last('lock')) }
}

/** The points of the first dark lamp: where the search starts. */
export function suspects(open: number): number[] {
  const g = SAFETY_CHAIN[open].group
  return SAFETY_CHAIN.map((p, i) => (p.group === g ? i : -1)).filter((i) => i >= 0)
}

/** Fewest measurements that surely find it among `n` points, halving each time. */
export const fewestMeasures = (n: number): number => Math.ceil(Math.log2(Math.max(1, n)))
