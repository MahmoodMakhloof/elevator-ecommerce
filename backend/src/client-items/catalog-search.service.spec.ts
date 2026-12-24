import { CatalogSearchService } from './catalog-search.service';
import { createMockPrisma } from '../../test/helpers/prisma.mock';

const item = (id: string, nameAr: string, extra: Record<string, any> = {}) => ({
  id,
  name: extra.name ?? '',
  nameAr,
  brand: extra.brand ?? null,
  description: extra.description ?? null,
  descriptionAr: extra.descriptionAr ?? null,
});

const CATALOG = [
  item('lock', 'كالون باب أوتوماتيك', { name: 'Automatic door lock', brand: 'Fermator' }),
  item('motor', 'موتور جير 7.5 حصان', { name: 'Geared motor 7.5 hp' }),
  item('cabin', 'كابينة ستانلس', { name: 'Stainless cabin' }),
  item('rope', 'حبل صلب 10 مم', { description: 'Steel rope for traction machines' }),
  item('button', 'زرار طلب', { descriptionAr: 'يستخدم مع الكالون والباب' }),
];

describe('CatalogSearchService', () => {
  let prisma: ReturnType<typeof createMockPrisma>;
  let service: CatalogSearchService;

  beforeEach(() => {
    prisma = createMockPrisma(['item']);
    prisma.item.aggregate.mockResolvedValue({
      _count: { _all: CATALOG.length },
      _max: { updatedAt: new Date('2026-10-01T00:00:00Z') },
    });
    prisma.item.findMany.mockResolvedValue(CATALOG);
    service = new CatalogSearchService(prisma as any);
  });

  it('returns null for a query with nothing searchable in it', async () => {
    expect(await service.search('  !! ')).toBeNull();
  });

  it('exact (normalised) matches still work, Arabic and English', async () => {
    expect((await service.search('كالون'))!.ids).toContain('lock');
    expect((await service.search('أوتوماتيك'))!.ids).toEqual(['lock']);
    expect((await service.search('اوتوماتيك'))!.ids).toEqual(['lock']);
    expect((await service.search('door LOCK'))!.ids).toEqual(['lock']);
    expect((await service.search('كابينه'))!.ids).toEqual(['cabin']);
  });

  it.each(['قلون', 'كلون', 'قالون', 'الكالون', 'كاللون'])(
    'spelling-by-ear "%s" finds the lock',
    async (q) => {
      const res = await service.search(q);
      expect(res!.ids[0]).toBe('lock');
      expect(res!.didYouMean).toBeUndefined();
    },
  );

  it('every word must match (AND), in any order', async () => {
    expect((await service.search('باب كلون'))!.ids).toEqual(['lock']);
    expect((await service.search('ماتور جير'))!.ids).toEqual(['motor']);
    expect((await service.search('ماتور ستانلس'))!.ids).toEqual([]);
  });

  it('ranks name matches (even by sound) above description-only matches', async () => {
    // "الكالون" is in the button's description verbatim, but the lock is
    // the product actually called that.
    expect((await service.search('الكالون'))!.ids).toEqual(['lock', 'button']);
    expect((await service.search('traction'))!.ids).toEqual(['rope']);
  });

  it('corrects a real typo to the nearest catalogue word and says so', async () => {
    const res = await service.search('كالوم');
    expect(res!.ids).toEqual(['lock', 'button']);
    expect(res!.didYouMean).toBe('كالون');
  });

  it('keeps the words that already matched when correcting the others', async () => {
    const res = await service.search('ستانلس كابينح');
    expect(res!.ids).toEqual(['cabin']);
    expect(res!.didYouMean).toBe('ستانلس كابينة');
  });

  it('gives up rather than guessing on words too far from anything', async () => {
    const res = await service.search('ثلاجة');
    expect(res!.ids).toEqual([]);
    expect(res!.didYouMean).toBeUndefined();
  });

  it('does not skeleton-match very short words (too many false hits)', async () => {
    // "بيب" folds to "بب", which would prefix-match "باب" — two letters are
    // not enough evidence that the customer meant a door.
    expect((await service.search('بيب'))!.ids).toEqual([]);
  });

  describe('precision on lookalike words', () => {
    const NOISY = [
      item('motor', 'موتور جير'),
      item('meter', 'لفة سلك 100 متر', { name: 'Cable roll 100 meter' }),
      item('kas', 'كنترول طوارئ كاس المطور'),
      item('fermator', 'باب فيرماتور خارجي'),
      item('pump', 'طلمبة بابا جوليو'),
      item('door', 'باب أتوماتيك'),
    ];
    beforeEach(() => prisma.item.findMany.mockResolvedValue(NOISY));

    it('"موتور"/"ماتور"/"motr" find the motor, not meters or "المطور"', async () => {
      expect((await service.search('موتور'))!.ids).toEqual(['motor']);
      expect((await service.search('ماتور'))!.ids).toEqual(['motor']);
      expect((await service.search('motr'))!.ids).toEqual([]);
    });

    it('matches from the start of a word, not inside one', async () => {
      // "ماتور" sits inside "فيرماتور" but nobody means the door brand by it.
      expect((await service.search('ماتور'))!.ids).not.toContain('fermator');
      expect((await service.search('فيرما'))!.ids).toEqual(['fermator']);
    });

    it('ranks a whole-word match above a word that merely starts with it', async () => {
      const ids = (await service.search('باب'))!.ids;
      expect(ids.slice(0, 2).sort()).toEqual(['door', 'fermator']); // both have the word "باب"
      expect(ids[2]).toBe('pump'); // "بابا" only starts with it
    });
  });

  it('caches the index until the catalogue changes', async () => {
    await service.search('كالون');
    await service.search('موتور');
    expect(prisma.item.findMany).toHaveBeenCalledTimes(1);

    prisma.item.aggregate.mockResolvedValue({
      _count: { _all: CATALOG.length },
      _max: { updatedAt: new Date('2026-10-02T00:00:00Z') },
    });
    prisma.item.findMany.mockResolvedValue([...CATALOG, item('new', 'باراشوت')]);
    expect((await service.search('براشوت'))!.ids).toEqual(['new']);
    expect(prisma.item.findMany).toHaveBeenCalledTimes(2);
  });

  it('only indexes active items', async () => {
    await service.search('كالون');
    expect(prisma.item.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { isActive: true } }),
    );
  });

  describe('what the workshop calls a part', () => {
    const SHOP = [
      { ...item('oil', 'زيت موتور 5 كجم'), categoryId: 'oils' },
      { ...item('m10', 'ماكينة مصعد مونتناري 10 حصان سرعتين'), categoryId: 'machines' },
      { ...item('m7', 'ماكينة مصعد سيكور 7.5 حصان'), categoryId: 'machines' },
      { ...item('rope', 'حبل صلب مصعد 8 مم — إيطالي'), categoryId: 'ropes' },
      { ...item('remote', 'جهاز أكسس ريموت وايرلس للمصعد'), categoryId: 'access' },
      { ...item('governor', 'منظم سرعة براشوت طارة علوية'), categoryId: 'governors' },
      { ...item('lock', 'كالون باب مصعد'), categoryId: 'locks' },
      { ...item('shoe', 'طقم كرسي حركة 16 مم'), categoryId: 'shoes' },
      { ...item('bare', 'ماكينة مصعد بدون كرسي'), categoryId: 'machines' },
    ];
    beforeEach(() => prisma.item.findMany.mockResolvedValue(SHOP));
    const ids = async (q: string) => (await service.search(q))!.ids;

    it.each([
      ['موتور 10 حصان', ['m10']],
      ['ماتور 7.5 حصان', ['m7']],
      ['واير 8 مم', ['rope']],
      ['سلك الجر', ['rope']],
      ['جفرنير', ['governor']],
      ['قفل باب', ['lock']],
      ['جايد شوز', ['shoe']],
    ])('«%s»', async (q, found) => expect(await ids(q)).toEqual(found));

    it('«موتور» leads with the machines, and «زيت موتور» is still the oil', async () => {
      expect((await ids('موتور')).slice(0, 3).sort()).toEqual(['bare', 'm10', 'm7']);
      expect(await ids('زيت موتور')).toEqual(['oil']);
    });

    it('named: every word has to be in the name, with no guess', async () => {
      const named = async (q: string) => (await service.search(q, { named: true }))!.ids;
      expect(await named('واير 8 مم')).toEqual(['rope']);
      expect(await named('ابواب')).toEqual(['lock']);
      expect(await named('قلون')).toEqual([]);
      expect((await service.search('كالوم', { named: true }))!.didYouMean).toBeUndefined();
    });

    it('a word that only starts like it comes after', async () => {
      expect(await ids('واير')).toEqual(['rope', 'remote']);
    });
  });

  describe('real-world phrasing', () => {
    const LIVE = [
      { ...item('sheave', 'طارة جر مونتناري 5 حبل'), categoryId: 'sheaves' },
      { ...item('m9', 'ماكينة مصعد مونتناري 9 حصان'), categoryId: 'machines' },
      { ...item('m10', 'ماكينة مصعد مونتناري 10 حصان'), categoryId: 'machines' },
      { ...item('card', 'كارت تحكم حسين 2024', { descriptionAr: 'اطلب عرض سعر' }), categoryId: 'cards' },
    ];
    beforeEach(() => prisma.item.findMany.mockResolvedValue(LIVE));

    it.each(['بكام كارت حسين', 'سعر كارت حسين', 'اسعار كارت حسين'])(
      'ignores price words around the part: "%s"',
      async (q) => expect((await service.search(q))!.ids).toEqual(['card']),
    );

    it('reads a vowel-less spelling of a long word ("مكنة" = "ماكينة")', async () => {
      expect((await service.search('مكنة مونتناري 10 حصان'))!.ids).toEqual(['m10']);
    });

    it('does not require the word for "lift" next to a part name', async () => {
      expect((await service.search('كارت حسين اسانسير'))!.ids).toEqual(['card']);
    });

    it('puts the category holding most of the hits first', async () => {
      const ids = (await service.search('مونتناري'))!.ids;
      expect(ids.slice(0, 2).sort()).toEqual(['m10', 'm9']);
      expect(ids[2]).toBe('sheave');
    });
  });
});
