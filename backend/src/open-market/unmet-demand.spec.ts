import { ACTIVE_TASK_STATUSES, canSetTaskStatus, classifyUnmet, groupUnmet, unmetGroupKey, unmetPartKey, type UnmetRequestRow } from './unmet-demand';

const row = (o: Partial<UnmetRequestRow> & { id: string }): UnmetRequestRow => ({
  title: 'ماكينة مونتناري 10 حصان',
  countryCode: 'EG',
  categoryId: 'cat-motor',
  regionId: 'reg-giza',
  createdAt: new Date('2026-12-01T10:00:00Z'),
  offerCount: 0,
  chosen: false,
  ...o,
});

describe('classifyUnmet', () => {
  it('no offers is unmet', () => expect(classifyUnmet({ offerCount: 0, chosen: false })).toBe('NO_OFFERS'));
  it('one offer nobody chose is unmet', () => expect(classifyUnmet({ offerCount: 1, chosen: false })).toBe('ONE_OFFER_NOT_BOUGHT'));
  it('one offer the customer contacted or bought is served', () => expect(classifyUnmet({ offerCount: 1, chosen: true })).toBeNull());
  it('two or more offers are served even if none was chosen (a choice existed)', () => {
    expect(classifyUnmet({ offerCount: 2, chosen: false })).toBeNull();
    expect(classifyUnmet({ offerCount: 5, chosen: true })).toBeNull();
  });
});

describe('unmetPartKey', () => {
  it('keeps the first two meaningful words, drops stop words and the article', () => {
    expect(unmetPartKey('ماكينة مونتناري 10 حصان')).toBe(unmetPartKey('ماكينة المونتناري ١٠ حصان'));
    expect(unmetPartKey('مطلوب قطعة Door operator Fermator').split(' ')).toHaveLength(2);
  });
  it('is empty for nothing meaningful and never longer than 80', () => {
    expect(unmetPartKey('')).toBe('');
    expect(unmetPartKey(null)).toBe('');
    expect(unmetPartKey('a'.repeat(200) + ' ' + 'b'.repeat(200)).length).toBeLessThanOrEqual(80);
  });
});

describe('groupUnmet', () => {
  it('groups by country, category, governorate and part; counts reasons; newest label first', () => {
    const groups = groupUnmet([
      row({ id: 'a', createdAt: new Date('2026-12-01T10:00:00Z'), title: 'ماكينة مونتناري 10 حصان' }),
      row({ id: 'b', createdAt: new Date('2026-12-03T10:00:00Z'), title: 'ماكينة مونتناري 8 حصان', offerCount: 1 }),
      row({ id: 'c', regionId: 'reg-cairo' }),
      row({ id: 'd', offerCount: 3 }),
      row({ id: 'e', offerCount: 1, chosen: true }),
    ]);
    expect(groups).toHaveLength(2);
    const giza = groups[0];
    expect(giza).toMatchObject({ regionId: 'reg-giza', count: 2, noOffers: 1, oneOffer: 1, label: 'ماكينة مونتناري 8 حصان' });
    expect(giza.requestIds).toEqual(['b', 'a']);
    expect(giza.latestAt).toEqual(new Date('2026-12-03T10:00:00Z'));
    expect(groups[1]).toMatchObject({ regionId: 'reg-cairo', count: 1 });
  });
  it('different countries never merge, and the key is stable', () => {
    const groups = groupUnmet([row({ id: 'a' }), row({ id: 'b', countryCode: 'SA' })]);
    expect(groups).toHaveLength(2);
    expect(groups[0].key).toBe(unmetGroupKey(groups[0]));
    expect(new Set(groups.map((g) => g.key)).size).toBe(2);
  });
  it('null category and region group together; a cap of 20 ids is kept', () => {
    const rows = Array.from({ length: 25 }, (_, i) => row({ id: `r${i}`, categoryId: null, regionId: null, createdAt: new Date(2026, 11, 1, 0, i) }));
    const [g] = groupUnmet(rows);
    expect(g.count).toBe(25);
    expect(g.requestIds).toHaveLength(20);
    expect(g.requestIds[0]).toBe('r24');
  });
  it('biggest group first, ties by recency', () => {
    const groups = groupUnmet([
      row({ id: 'a', categoryId: 'x', createdAt: new Date('2026-12-01') }),
      row({ id: 'b', categoryId: 'y', createdAt: new Date('2026-12-05') }),
      row({ id: 'c', categoryId: 'z', createdAt: new Date('2026-12-02') }),
      row({ id: 'd', categoryId: 'z', createdAt: new Date('2026-12-03') }),
    ]);
    expect(groups.map((g) => g.categoryId)).toEqual(['z', 'y', 'x']);
  });
});

describe('task status rules', () => {
  it('admins move OPEN, IN_PROGRESS and NONE around, never to or from TRADER_ADDED by hand', () => {
    expect(canSetTaskStatus('OPEN', 'IN_PROGRESS')).toBe(true);
    expect(canSetTaskStatus('IN_PROGRESS', 'NONE')).toBe(true);
    expect(canSetTaskStatus('NONE', 'OPEN')).toBe(true);
    expect(canSetTaskStatus('OPEN', 'TRADER_ADDED')).toBe(false);
    expect(canSetTaskStatus('TRADER_ADDED', 'OPEN')).toBe(false);
    expect(canSetTaskStatus('OPEN', 'OPEN')).toBe(false);
  });
  it('OPEN and IN_PROGRESS are the active statuses', () => expect([...ACTIVE_TASK_STATUSES]).toEqual(['OPEN', 'IN_PROGRESS']));
});
