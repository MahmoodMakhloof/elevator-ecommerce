/**
 * The ways a shelf is asked for: by maker, by origin, by size («ماكينة اسانسير إيطالي», «كونتاكتور 50 أمبير», «واير 11 مم»).
 * Each one with enough products is a page of its own on the site and a quick choice in the app. All of it is read from the
 * products' own data (maker, specifications); nothing here is typed per product. docs/CATALOGUE.md.
 */

export type FacetKind = 'brand' | 'origin' | 'power' | 'speeds' | 'current' | 'diameter' | 'size' | 'load' | 'width' | 'design' | 'type' | 'poles' | 'series' | 'wires';

export interface ShelfItem {
  id: string;
  slug: string | null;
  name: string;
  nameAr: string | null;
  brand: { slug: string; name: string; nameAr: string | null; country?: string | null } | null;
  specs: Record<string, unknown>;
  hasImage: boolean;
}

export interface FacetValue {
  kind: FacetKind;
  /** The last part of its address: /categories/<shelf>/<slug>. */
  slug: string;
  ar: string;
  en: string;
  /** For what is measured: sizes stand in their order, and near sizes are near. */
  n?: number;
}

export interface Facet extends FacetValue {
  count: number;
  /** Set when nearly all this maker makes is on this shelf: its own page (/brands/<slug>) already is this page. */
  brandPage?: true;
}

/** What each shelf is asked for by, in the order it is offered. A shelf not named here is asked for as a whole. */
export const SHELF_AXES: Record<string, FacetKind[]> = {
  'geared-machines': ['origin', 'power', 'speeds', 'brand'],
  'gearless-machines': ['origin', 'load', 'brand'],
  'steel-wire-ropes': ['origin', 'diameter', 'type', 'brand'],
  'sheaves-and-pulleys': ['type'],
  'rope-attachments': ['type'],
  'governors-and-safety-gear': ['origin'],
  'control-cards': ['brand'],
  'control-panels': ['type', 'brand'],
  'inverters-and-drives': ['power', 'series', 'brand'],
  contactors: ['current', 'origin', 'brand'],
  'circuit-breakers': ['current', 'poles', 'brand'],
  'overload-relays': ['brand'],
  relays: ['brand'],
  'emergency-rescue-devices': ['brand'],
  'semi-automatic-doors': ['design', 'width', 'origin', 'brand'],
  'automatic-doors': ['type', 'origin', 'width', 'brand'],
  'door-locks': ['origin', 'brand'],
  'door-cams': ['origin', 'brand'],
  'door-closers': ['origin', 'brand'],
  'car-operating-panels': ['brand'],
  'guide-rails': ['size', 'type', 'origin', 'brand'],
  'guide-shoes-and-liners': ['type', 'size'],
  'rail-brackets-and-fishplates': ['type'],
  'magnetic-switches': ['origin'],
  'travelling-cables': ['origin', 'wires', 'brand'],
};

/** Fewer products than this do not make a page worth opening. */
export const MIN_FACET = 3;
/** A choice that keeps more of the shelf than this is the shelf itself. */
const MAX_SHARE = 0.9;
/** A maker with this much of its range on one shelf is answered by its own page. */
const OWN_PAGE_SHARE = 0.75;

const ORIGINS: Record<string, [slug: string, en: string]> = {
  إيطالي: ['italian', 'Italian'],
  تركي: ['turkish', 'Turkish'],
  صيني: ['chinese', 'Chinese'],
  ألماني: ['german', 'German'],
  كوري: ['korean', 'Korean'],
  ياباني: ['japanese', 'Japanese'],
  إسباني: ['spanish', 'Spanish'],
  مصري: ['egyptian', 'Egyptian'],
};
const COUNTRY_ORIGIN: Record<string, string> = { Italy: 'إيطالي', Turkey: 'تركي', China: 'صيني', Germany: 'ألماني', 'South Korea': 'كوري', Japan: 'ياباني', Spain: 'إسباني', Egypt: 'مصري' };
/** A machine whose name does not say its origin is asked for by its maker's country: «ماكينة إيطالي» means a Montanari too. */
const MAKER_IS_ORIGIN = new Set(['geared-machines', 'gearless-machines']);

const UNITS: Record<string, { slug: string; en: string }> = {
  حصان: { slug: 'hp', en: 'HP' },
  'كيلو وات': { slug: 'kw', en: 'kW' },
  أمبير: { slug: 'amp', en: 'A' },
  مم: { slug: 'mm', en: 'mm' },
  سم: { slug: 'cm', en: 'cm' },
  كجم: { slug: 'kg', en: 'kg' },
  خط: { slug: 'wire', en: 'wires' },
};

const text = (item: ShelfItem, ...keys: string[]): string => {
  for (const k of keys) {
    const v = item.specs[k];
    if (typeof v === 'string' && v.trim()) return v.trim();
    if (typeof v === 'number') return String(v);
  }
  return '';
};

const nameOf = (item: ShelfItem) => item.nameAr || item.name;

/** «10 حصان» → 10-hp. A bare number takes the unit its key means; a range or a pair («8 / 16») is no single size. */
function measured(kind: FacetKind, raw: string, units: string[], bare?: string): FacetValue[] {
  const m = /^(\d+(?:\.\d+)?)\s*(.*)$/.exec(raw);
  if (!m) return [];
  const unit = m[2] ? units.find((u) => m[2] === u) : bare;
  if (!unit) return [];
  const u = UNITS[unit];
  return [{ kind, slug: `${m[1].replace('.', '-')}-${u.slug}`, ar: `${m[1]} ${unit}`, en: `${m[1]} ${u.en}`, n: Number(m[1]) }];
}

/** Words of a shelf's own: which value of the catalogue's field is which choice. */
type Word = [test: RegExp, slug: string, ar: string, en: string];
const DESIGNS: Word[] = [
  [/نمطي/, 'standard', 'نمطي', 'Standard'],
  [/ديكوري/, 'decor', 'ديكوري', 'Decor'],
  [/فورجيه/, 'wrought-iron', 'فورجيه', 'Wrought iron'],
  [/بانوراما/, 'panorama', 'بانوراما', 'Panorama'],
];
const TYPES: Record<string, Word[]> = {
  'steel-wire-ropes': [[/براشوت/, 'governor', 'حبل براشوت', 'Governor rope']],
  'control-panels': [
    [/ميكروبروسيسور/, 'microprocessor', 'ميكروبروسيسور', 'Microprocessor'],
    [/انفرتر/, 'inverter', 'انفرتر', 'Inverter'],
  ],
  'guide-rails': [[/طقم/, 'sets', 'طقم دلائل', 'Rail set']],
  'automatic-doors': [
    [/داخلي/, 'cabin', 'داخلي (باب كابينة)', 'Cabin door'],
    [/خارجي/, 'landing', 'خارجي (باب دور)', 'Landing door'],
  ],
  'sheaves-and-pulleys': [
    [/مناول/, 'deflector', 'طارة مناولة', 'Deflector sheave'],
    [/طارة جر/, 'traction', 'طارة جر', 'Traction sheave'],
  ],
  'guide-shoes-and-liners': [
    [/كرسي كابينة/, 'cabin', 'كرسي كابينة', 'Cabin guide shoe'],
    [/كرسي تقل/, 'counterweight', 'كرسي تقل', 'Counterweight guide shoe'],
    [/حشو/, 'liners', 'حشو كرسي', 'Shoe liner'],
  ],
  'rail-brackets-and-fishplates': [
    // The clip holds the rail's foot on its bracket; the plate joins two rails end to end.
    [/سبورتينة/, 'rail-clips', 'سبورتينة', 'Rail clip'],
    [/كابولي/, 'brackets', 'كابولي', 'Bracket'],
    [/فلانشة/, 'fishplates', 'فلانشة', 'Fishplate'],
  ],
  'rope-attachments': [
    [/شداد/, 'tensioners', 'شداد حبال', 'Rope tensioner'],
    [/كلبس/, 'clamps', 'كلبس حبل', 'Rope clamp'],
  ],
};
/** Shelves whose kinds are said in the name and not in a field. */
const TYPE_IN_NAME = new Set(['control-panels', 'guide-rails']);
const SPEEDS: Word[] = [
  [/^سرعتين/, '2-speed', 'سرعتين', 'Two speed'],
  [/^سرعة واحدة/, '1-speed', 'سرعة واحدة', 'Single speed'],
];
const POLES: Word[] = [
  [/^أحادي/, '1-pole', 'أحادي', 'Single pole'],
  [/^ثنائي/, '2-pole', 'ثنائي', 'Two pole'],
  [/^ثلاثي/, '3-pole', 'ثلاثي', 'Three pole'],
];
const words = (kind: FacetKind, list: Word[] | undefined, raw: string): FacetValue[] =>
  raw && list ? list.filter(([test]) => test.test(raw)).map(([, slug, ar, en]) => ({ kind, slug, ar, en })) : [];

const READ: Record<FacetKind, (item: ShelfItem, shelf: string) => FacetValue[]> = {
  brand: (i) => (i.brand ? [{ kind: 'brand', slug: i.brand.slug, ar: i.brand.nameAr || i.brand.name, en: i.brand.name }] : []),
  origin: (i, shelf) => {
    const said = text(i, 'المنشأ') || (MAKER_IS_ORIGIN.has(shelf) ? COUNTRY_ORIGIN[i.brand?.country ?? ''] ?? '' : '');
    const o = ORIGINS[said];
    return o ? [{ kind: 'origin', slug: o[0], ar: said, en: o[1] }] : [];
  },
  power: (i) => measured('power', text(i, 'القدرة'), ['حصان', 'كيلو وات']),
  speeds: (i) => words('speeds', SPEEDS, text(i, 'السرعات')),
  current: (i) => measured('current', text(i, 'التيار المقنن', 'التيار'), ['أمبير']),
  diameter: (i) => measured('diameter', text(i, 'القطر'), ['مم']),
  size: (i) => measured('size', text(i, 'مقاس الدليل', 'المقاس'), ['مم']),
  load: (i) => measured('load', text(i, 'الحمولة'), ['كجم'], 'كجم'),
  width: (i) => measured('width', text(i, 'العرض'), ['سم']),
  design: (i) => words('design', DESIGNS, text(i, 'التصميم')),
  type: (i, shelf) => words('type', TYPES[shelf], TYPE_IN_NAME.has(shelf) ? nameOf(i) : text(i, 'النوع')),
  poles: (i) => words('poles', POLES, text(i, 'عدد الأقطاب')),
  series: (i) => {
    const m = /(?:ATV|Altivar\s*)(\d{2,3})/i.exec(text(i, 'السلسلة'));
    return m ? [{ kind: 'series', slug: `atv${m[1]}`, ar: `ATV${m[1]}`, en: `ATV${m[1]}` }] : [];
  },
  // The trade says خط, طرف and بول for the same thing; some cables say it in the name only.
  wires: (i) => measured('wires', /^\d+/.exec(text(i, 'عدد الأطراف'))?.[0] ?? /(\d+)\s*(?:خط|طرف|بول)/.exec(nameOf(i))?.[1] ?? '', [], 'خط'),
};

/** What else sets two products of a shelf apart, though nobody asks for the shelf by it. */
const ALSO_SAID: Record<string, FacetKind[]> = { 'geared-machines': ['load'], 'gearless-machines': ['power'] };

/** What a product says of itself, by the shelf's own measures: the columns that compare it with the others. */
export const factsOf = (item: ShelfItem, shelf: string): Partial<Record<FacetKind, string>> =>
  Object.fromEntries([...(SHELF_AXES[shelf] ?? []), ...(ALSO_SAID[shelf] ?? [])].filter((k) => k !== 'brand').flatMap((k) => READ[k](item, shelf).slice(0, 1).map((v) => [k, v.ar])));

/** Every choice a product answers to on its shelf. */
export const valuesOf = (item: ShelfItem, shelf: string): FacetValue[] => (SHELF_AXES[shelf] ?? []).flatMap((k) => READ[k](item, shelf));

/** The choices worth offering on a shelf, each with the products it keeps. `ranges`: how many products each maker has in the whole store. */
export function shelfFacets(shelf: string, items: ShelfItem[], ranges: ReadonlyMap<string, number>): { facets: Facet[]; members: Map<string, string[]> } {
  const axes = SHELF_AXES[shelf] ?? [];
  const found = new Map<string, FacetValue>();
  const members = new Map<string, string[]>();
  for (const i of items)
    for (const v of valuesOf(i, shelf)) {
      if (!found.has(v.slug)) found.set(v.slug, v);
      members.set(v.slug, [...(members.get(v.slug) ?? []), i.id]);
    }
  const facets = [...found.values()]
    .map((v): Facet => {
      const count = members.get(v.slug)!.length;
      const range = v.kind === 'brand' ? ranges.get(v.slug) ?? count : 0;
      return { ...v, count, ...(range && count / range >= OWN_PAGE_SHARE ? { brandPage: true as const } : {}) };
    })
    .filter((f) => f.count >= MIN_FACET && f.count <= items.length * MAX_SHARE)
    .sort((a, b) => axes.indexOf(a.kind) - axes.indexOf(b.kind) || (a.n !== undefined && b.n !== undefined ? (a.en.split(' ')[1] ?? '').localeCompare(b.en.split(' ')[1] ?? '') || a.n - b.n : b.count - a.count || a.slug.localeCompare(b.slug)));
  const kept = new Set(facets.map((f) => f.slug));
  for (const slug of members.keys()) if (!kept.has(slug)) members.delete(slug);
  return { facets, members };
}

/** A small steady number of a pair, so products that are equally near are shared out and not the same few every time. */
function pairNumber(a: string, b: string): number {
  let h = 2166136261;
  for (const c of `${a}|${b}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (h >>> 0) / 2 ** 32;
}

const MEASURED = new Set<FacetKind>(['power', 'current', 'diameter', 'size', 'load', 'width', 'wires']);
const WEIGHT: Partial<Record<FacetKind, number>> = { brand: 4, type: 3, design: 1.5, poles: 1.5, series: 1.5, speeds: 1, origin: 1 };

function nearness(item: ShelfItem, other: ShelfItem, shelf: string): number {
  // Every axis, not only those the shelf offers: a rope attachment is near another of its size though no page asks for it.
  const kinds = Object.keys(READ) as FacetKind[];
  let score = 0;
  for (const k of kinds) {
    const [a, b] = [READ[k](item, shelf)[0], READ[k](other, shelf)[0]];
    if (!a || !b) continue;
    if (a.slug === b.slug) score += MEASURED.has(k) ? 3 : WEIGHT[k] ?? 0;
    else if (MEASURED.has(k) && a.n && b.n && a.en.split(' ')[1] === b.en.split(' ')[1]) score += Math.max(0, 2 * (1 - (3 * Math.abs(a.n - b.n)) / Math.max(a.n, b.n)));
  }
  return score + (other.hasImage ? 0.3 : 0) + 0.6 * pairNumber(item.id, other.id);
}

/**
 * What to look at next to a product: its maker's other sizes and other makers' same size, not the first few of the shelf.
 * The one after it on the shelf is always among them, so no product is left without a way in.
 */
export function similarTo(item: ShelfItem, shelfItems: ShelfItem[], shelf: string, count = 8): ShelfItem[] {
  const others = shelfItems.filter((o) => o.id !== item.id);
  if (others.length <= count) return others;
  const ranked = others.map((o) => ({ o, s: nearness(item, o, shelf) })).sort((a, b) => b.s - a.s || a.o.id.localeCompare(b.o.id));
  const mine = (o: ShelfItem) => !!item.brand && o.brand?.slug === item.brand.slug;
  // Room is kept for other makers: comparing them is why a buyer looks.
  const most = Math.ceil(count / 2);
  const picked = [...ranked.filter((r) => mine(r.o)).slice(0, most), ...ranked.filter((r) => !mine(r.o))].slice(0, count - 1);
  if (picked.length < count - 1) picked.push(...ranked.filter((r) => !picked.includes(r)).slice(0, count - 1 - picked.length));
  const list = picked.sort((a, b) => b.s - a.s).map((r) => r.o);
  const order = [...shelfItems].sort((a, b) => a.id.localeCompare(b.id));
  const next = order[(order.findIndex((o) => o.id === item.id) + 1) % order.length];
  const last = list.some((o) => o.id === next.id) ? ranked.find((r) => !list.includes(r.o))?.o : next;
  return last ? [...list, last] : list;
}

/** `facet=italian,10-hp` (repeated or comma-separated): a few choices at most, and nothing that is not the shape of one. */
export function parseFacets(raw?: string | string[]): string[] | undefined {
  const parts = (Array.isArray(raw) ? raw : [raw ?? '']).flatMap((r) => String(r).split(',')).map((s) => s.trim()).filter(Boolean);
  if (!parts.length) return undefined;
  // What cannot be a choice is kept as one that matches nothing, so a broken address never shows the whole shelf.
  return [...new Set(parts)].slice(0, 6).map((p) => (/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(p) && p.length <= 40 ? p : '-'));
}
