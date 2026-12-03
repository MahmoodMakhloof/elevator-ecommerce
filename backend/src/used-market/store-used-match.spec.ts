import { brandsConflict, newEquivalentScore, partTokens, pickNewEquivalent, rankUsedAlternatives, usedAlternativeScore } from './store-used-match';

const item = { id: 'i1', name: 'Door Operator', nameAr: 'ماكينة باب أوتوماتيك', brand: 'Fermator' };
const L = (id: string, title: string, extra: Record<string, unknown> = {}) => ({ id, title, brand: null as string | null, model: null as string | null, publishedAt: new Date('2026-01-01'), ...extra });

describe('store-used-match', () => {
  it('ignores state words', () => {
    expect(partTokens('ماكينة باب مستعمل فائض')).toEqual(expect.not.arrayContaining(['مستعمل', 'فائض']));
  });

  it('brand conflict only when both known and different', () => {
    expect(brandsConflict('Fermator', 'Wittur')).toBe(true);
    expect(brandsConflict('Fermator', 'fermator')).toBe(false);
    expect(brandsConflict(null, 'Wittur')).toBe(false);
  });

  it('matches an Arabic listing by name tokens and rejects other brands', () => {
    expect(usedAlternativeScore(item, L('a', 'ماكينة باب أوتوماتيك مستعملة'))).toBeGreaterThanOrEqual(0.5);
    expect(usedAlternativeScore(item, L('b', 'ماكينة باب أوتوماتيك', { brand: 'Wittur' }))).toBe(0);
    expect(usedAlternativeScore(item, L('c', 'حبال صلب 10 مم'))).toBeLessThan(0.5);
  });

  it('ranks best first, drops weak matches, is deterministic on ties', () => {
    const rows = [
      L('z', 'ماكينة باب أوتوماتيك'),
      L('a', 'ماكينة باب أوتوماتيك'),
      L('m', 'ماكينة باب أوتوماتيك', { brand: 'Fermator' }),
      L('x', 'كنترول'),
    ];
    const out = rankUsedAlternatives(item, rows, 6);
    expect(out.map((r) => r.id)).toEqual(['m', 'a', 'z']);
    expect(rankUsedAlternatives(item, rows, 1)).toHaveLength(1);
  });

  it('new equivalent: only in-stock priced products over the threshold', () => {
    const listing = L('l1', 'ماكينة باب أوتوماتيك مستعملة', { brand: 'Fermator' });
    const cands = [
      { id: 'p1', name: 'Door Operator', nameAr: 'ماكينة باب أوتوماتيك', brand: 'Fermator', inStock: false, price: 900 },
      { id: 'p2', name: 'Door Operator', nameAr: 'ماكينة باب أوتوماتيك', brand: 'Fermator', inStock: true, price: 1000 },
      { id: 'p3', name: 'Door Operator', nameAr: 'ماكينة باب أوتوماتيك', brand: 'Wittur', inStock: true, price: 800 },
      { id: 'p4', name: 'Rope', nameAr: 'حبل', brand: null, inStock: true, price: 50 },
    ];
    expect(newEquivalentScore(listing, cands[2])).toBe(0);
    expect(pickNewEquivalent(listing, cands)?.id).toBe('p2');
    expect(pickNewEquivalent(listing, [cands[0], cands[3]])).toBeNull();
  });
});
