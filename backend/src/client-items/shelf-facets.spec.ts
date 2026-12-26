import { MIN_FACET, SHELF_AXES, factsOf, parseFacets, shelfFacets, similarTo, valuesOf, type ShelfItem } from './shelf-facets';

let n = 0;
const item = (nameAr: string, specs: Record<string, unknown> = {}, brand?: [slug: string, nameAr: string, country?: string]): ShelfItem => ({
  id: `i${String(++n).padStart(4, '0')}`,
  slug: null,
  name: nameAr,
  nameAr,
  brand: brand ? { slug: brand[0], name: brand[0], nameAr: brand[1], country: brand[2] ?? null } : null,
  specs,
  hasImage: true,
});
const slugs = (i: ShelfItem, shelf: string) => valuesOf(i, shelf).map((v) => v.slug);

describe('shelf choices', () => {
  it("reads a product's choices from its own data", () => {
    expect(slugs(item('ماكينة مصعد سيكور 10 حصان سرعتين — إيطالي', { القدرة: '10 حصان', المنشأ: 'إيطالي', السرعات: 'سرعتين' }, ['sicor', 'سيكور', 'Italy']), 'geared-machines')).toEqual(['italian', '10-hp', '2-speed', 'sicor']);
    expect(slugs(item('حبل صلب مصعد 6.5 مم — ألماني', { القطر: '6.5 مم', المنشأ: 'ألماني' }), 'steel-wire-ropes')).toEqual(['german', '6-5-mm']);
    expect(slugs(item('قاطع تيار شنايدر ثلاثي 100 أمبير', { 'التيار المقنن': '100 أمبير', 'عدد الأقطاب': 'ثلاثي (ثلاثة أقطاب)' }), 'circuit-breakers')).toEqual(['100-amp', '3-pole']);
    expect(slugs(item('انفرتر شنايدر', { السلسلة: 'Altivar 320', القدرة: '11 كيلو وات' }), 'inverters-and-drives')).toEqual(['11-kw', 'atv320']);
  });

  it("takes a machine's origin from its maker when the product does not say it, and nothing else's", () => {
    const montanari: [string, string, string] = ['montanari', 'مونتناري', 'Italy'];
    expect(slugs(item('ماكينة مصعد مونتناري 9 حصان', { القدرة: '9 حصان' }, montanari), 'geared-machines')).toContain('italian');
    // Schneider is French; where a breaker of theirs was made is not for the shelf to guess.
    expect(slugs(item('كونتاكتور شنايدر', {}, ['schneider', 'شنايدر', 'Italy']), 'contactors')).toEqual(['schneider']);
  });

  it('reads the wires of a cable however the trade counts them', () => {
    for (const [name, specs] of [['كابل مرن 24 طرف', { 'عدد الأطراف': '24' }], ['كابل مرن', { 'عدد الأطراف': '24 بول' }], ['كابل مرن سانكا 24 خط × 0.75 مم', {}]] as const) expect(slugs(item(name, specs), 'travelling-cables')).toEqual(['24-wire']);
    expect(slugs(item('حامل كابل مرن للمصعد'), 'travelling-cables')).toEqual([]);
  });

  it("tells a product's measures for comparing, its load too though no page asks for it", () => {
    const machine = item('ماكينة', { القدرة: '10 حصان', الحمولة: '630 كجم', السرعات: 'سرعتين' }, ['montanari', 'مونتناري', 'Italy']);
    expect(factsOf(machine, 'geared-machines')).toEqual({ origin: 'إيطالي', power: '10 حصان', speeds: 'سرعتين', load: '630 كجم' });
    expect(factsOf(item('زيت'), 'oils-and-lubricants')).toEqual({});
  });

  it('gives no size to a pair or a range', () => {
    expect(slugs(item('كارت', { القدرة: '8 / 16' }), 'geared-machines')).toEqual([]);
    expect(slugs(item('طقم دليل 9+5 مم'), 'guide-rails')).toEqual(['sets']);
  });

  it('offers a choice only with enough products, never one that is the whole shelf, sizes in their order', () => {
    const list = [
      ...Array.from({ length: 4 }, () => item('م', { القدرة: '12 حصان', المنشأ: 'إيطالي' })),
      ...Array.from({ length: 3 }, () => item('م', { القدرة: '9 حصان', المنشأ: 'إيطالي' })),
      ...Array.from({ length: MIN_FACET - 1 }, () => item('م', { القدرة: '20 حصان', المنشأ: 'إيطالي' })),
    ];
    const { facets, members } = shelfFacets('geared-machines', list, new Map());
    expect(facets.map((f) => [f.slug, f.count])).toEqual([['9-hp', 3], ['12-hp', 4]]);
    expect([...members.keys()].sort()).toEqual(['12-hp', '9-hp']);
    expect(members.get('9-hp')).toHaveLength(3);
  });

  it("sends a maker found on one shelf only to the maker's own page", () => {
    const list = [
      ...Array.from({ length: 4 }, () => item('م', {}, ['montanari', 'مونتناري'])),
      ...Array.from({ length: 4 }, () => item('م', {}, ['sicor', 'سيكور'])),
    ];
    const { facets } = shelfFacets('geared-machines', list, new Map([['montanari', 5], ['sicor', 12]]));
    expect(facets.map((f) => [f.slug, f.brandPage ?? false])).toEqual([['montanari', true], ['sicor', false]]);
  });

  it('gives every address of a shelf one meaning', () => {
    // A maker called as a kind is («cabin») would make two pages of one address.
    const fixed = Object.keys(SHELF_AXES).flatMap((s) => valuesOf(item('طقم ميكروبروسيسور انفرتر', { النوع: 'باب كابينة (داخلي)', التصميم: 'نمطي' }), s).map((v) => v.slug));
    for (const slug of fixed) expect(slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });
});

describe('similarTo', () => {
  const brands: [string, string][] = [['a', 'أ'], ['b', 'ب'], ['c', 'ج']];
  const shelf = brands.flatMap((b) => [6, 8, 9, 10, 12, 15, 20].map((hp) => item(`ماكينة ${b[1]} ${hp} حصان`, { القدرة: `${hp} حصان` }, b)));
  const of = (brand: string, hp: number) => shelf.find((i) => i.brand!.slug === brand && i.specs['القدرة'] === `${hp} حصان`)!;

  it("shows the maker's near sizes and other makers' same size, never itself", () => {
    const near = similarTo(of('a', 10), shelf, 'geared-machines');
    expect(near).toHaveLength(8);
    expect(near).not.toContain(of('a', 10));
    expect(near).toEqual(expect.arrayContaining([of('a', 9), of('a', 12), of('b', 10), of('c', 10)]));
    expect(near.filter((i) => i.brand!.slug !== 'a').length).toBeGreaterThanOrEqual(3);
  });

  it('leaves no product without a way in, and does not send every page to the same few', () => {
    const many = Array.from({ length: 60 }, (_, i) => item(`باب ${i}`, { العرض: i % 9 ? '70 سم' : '80 سم' }, ['has', 'هاس']));
    const into = new Map<string, number>();
    for (const i of many) for (const o of similarTo(i, many, 'semi-automatic-doors')) into.set(o.id, (into.get(o.id) ?? 0) + 1);
    expect(many.filter((i) => !into.get(i.id))).toEqual([]);
    expect(Math.max(...into.values())).toBeLessThan(30);
  });

  it('answers the same each time, and with all there is on a small shelf', () => {
    expect(similarTo(of('b', 8), shelf, 'geared-machines')).toEqual(similarTo(of('b', 8), [...shelf].reverse(), 'geared-machines'));
    expect(similarTo(shelf[0], shelf.slice(0, 4), 'geared-machines')).toEqual(shelf.slice(1, 4));
  });
});

describe('parseFacets', () => {
  it('reads choices, repeated or comma-separated, and none', () => {
    expect(parseFacets('italian,10-hp')).toEqual(['italian', '10-hp']);
    expect(parseFacets(['italian', 'italian', 'atv320'])).toEqual(['italian', 'atv320']);
    expect(parseFacets(undefined)).toBeUndefined();
    expect(parseFacets('')).toBeUndefined();
  });

  it('keeps what is not a choice as one that matches nothing', () => {
    expect(parseFacets("italian,A'; --")).toEqual(['italian', '-']);
  });
});
