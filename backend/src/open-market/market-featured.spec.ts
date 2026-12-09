import { hasFeaturedCapacity, isPlacementLive, placementCategoryKeys, rankFeatured } from './market-featured';
import { DEFAULT_MARKET_SETTINGS, MARKET_SETTING_KEYS, featuredAmount, parseFeaturedPrices, parseMarketSettings } from './market-phase';

/** Growth item 8 — «ظهور مميز»: the pure rules. */
describe('featured placement rules', () => {
  const now = new Date('2026-12-09T12:00:00Z');
  const at = (iso: string) => new Date(iso);

  describe('settings', () => {
    it('ships off, with no prices and 3 per category', () => {
      const s = parseMarketSettings({});
      expect(s.featuredEnabled).toBe(false);
      expect(s.featuredPrices).toEqual({});
      expect(s.featuredMaxPerCategory).toBe(3);
      expect(DEFAULT_MARKET_SETTINGS.featuredEnabled).toBe(false);
    });

    it('reads the switch and the cap', () => {
      const s = parseMarketSettings({ [MARKET_SETTING_KEYS.featuredEnabled]: '1', [MARKET_SETTING_KEYS.featuredMaxPerCategory]: '5' });
      expect(s.featuredEnabled).toBe(true);
      expect(s.featuredMaxPerCategory).toBe(5);
      // Out of range falls back to the default.
      expect(parseMarketSettings({ [MARKET_SETTING_KEYS.featuredMaxPerCategory]: '0' }).featuredMaxPerCategory).toBe(3);
    });

    it('prices: a number means every category; per-category overrides; garbage is dropped', () => {
      expect(parseFeaturedPrices('{"eg":300}')).toEqual({ EG: { '*': 300 } });
      expect(parseFeaturedPrices({ SA: { '*': 50, cat1: 80, bad: -1, nope: 'x' } })).toEqual({ SA: { '*': 50, cat1: 80 } });
      expect(parseFeaturedPrices('not json')).toEqual({});
      expect(parseFeaturedPrices('[1,2]')).toEqual({});
      expect(parseFeaturedPrices({ EGY: 10, KW: 0 })).toEqual({});
    });

    it('amount: category price, else the country price, × months; null without a price', () => {
      const s = { featuredPrices: { EG: { '*': 300, cat1: 500 } } };
      expect(featuredAmount(s, 'eg', 'cat1', 3)).toBe(1500);
      expect(featuredAmount(s, 'EG', 'other', 2)).toBe(600);
      expect(featuredAmount(s, 'SA', 'cat1', 1)).toBeNull();
      expect(featuredAmount(s, 'EG', 'cat1', 0)).toBeNull();
      expect(featuredAmount({ featuredPrices: { KW: { '*': 1.25 } } }, 'KW', 'c', 3)).toBe(3.75);
    });
  });

  describe('live and expiry', () => {
    const p = (status: string, startsAt: string | null, endsAt: string | null) => ({ status, startsAt: startsAt ? at(startsAt) : null, endsAt: endsAt ? at(endsAt) : null });

    it('ACTIVE inside its period is live', () => {
      expect(isPlacementLive(p('ACTIVE', '2026-12-01T00:00:00Z', '2027-01-01T00:00:00Z'), now)).toBe(true);
    });

    it('expired (endsAt passed, exactly at the end too), not started, or not ACTIVE is not live', () => {
      expect(isPlacementLive(p('ACTIVE', '2026-11-01T00:00:00Z', '2026-12-01T00:00:00Z'), now)).toBe(false);
      expect(isPlacementLive(p('ACTIVE', '2026-11-09T12:00:00Z', '2026-12-09T12:00:00Z'), now)).toBe(false);
      expect(isPlacementLive(p('ACTIVE', '2026-12-10T00:00:00Z', '2027-01-10T00:00:00Z'), now)).toBe(false);
      for (const s of ['PENDING', 'RECEIPT_SUBMITTED', 'REJECTED', 'CANCELLED']) {
        expect(isPlacementLive(p(s, '2026-12-01T00:00:00Z', '2027-01-01T00:00:00Z'), now)).toBe(false);
      }
      expect(isPlacementLive(p('ACTIVE', null, null), now)).toBe(false);
    });
  });

  describe('capacity', () => {
    it('a new trader fits under the cap, not at it', () => {
      expect(hasFeaturedCapacity(['a', 'b'], 'c', 3)).toBe(true);
      expect(hasFeaturedCapacity(['a', 'b', 'c'], 'd', 3)).toBe(false);
    });
    it('a trader already featured here extends without a second slot', () => {
      expect(hasFeaturedCapacity(['a', 'b', 'c'], 'a', 3)).toBe(true);
    });
    it('several bookings of one trader count once', () => {
      expect(hasFeaturedCapacity(['a', 'a', 'b'], 'c', 3)).toBe(true);
    });
  });

  it('category keys: the request category and its parent', () => {
    expect(placementCategoryKeys('child', 'parent')).toEqual(['child', 'parent']);
    expect(placementCategoryKeys('top', null)).toEqual(['top']);
    expect(placementCategoryKeys(null, null)).toEqual([]);
  });

  describe('ranking', () => {
    type O = { id: string; traderId: string; price: number; status: string };
    const o = (id: string, traderId: string, price: number, status = 'ACTIVE'): O => ({ id, traderId, price, status });
    const rank = (offers: O[], featured: string[], enabled = true) =>
      rankFeatured(offers, new Set(featured), enabled, (x) => x.price, (x) => x.status === 'ACTIVE').map((x) => x.id);
    const list = [o('1', 'cheap', 100), o('2', 'mid', 200), o('3', 'feat', 300), o('4', 'top', 400)];

    it('switch off: unchanged', () => {
      expect(rank(list, ['feat'], false)).toEqual(['1', '2', '3', '4']);
    });

    it('no featured trader among the offers: unchanged', () => {
      expect(rank(list, ['someone-else'])).toEqual(['1', '2', '3', '4']);
      expect(rank(list, [])).toEqual(['1', '2', '3', '4']);
    });

    it('the cheapest offer stays first; featured offers come next; nothing is dropped', () => {
      const out = rank(list, ['feat']);
      expect(out).toEqual(['1', '3', '2', '4']);
      expect([...out].sort()).toEqual(['1', '2', '3', '4']);
    });

    it('a featured trader that is also the cheapest just stays first', () => {
      expect(rank(list, ['cheap'])).toEqual(['1', '2', '3', '4']);
    });

    it('several featured keep their relative order', () => {
      expect(rank(list, ['top', 'feat'])).toEqual(['1', '3', '4', '2']);
    });

    it('the cheapest is the cheapest ACTIVE offer, wherever it sits (subscriber ranking may have moved it)', () => {
      const moved = [o('sub', 'subscriber', 500), o('exp', 'x', 50, 'EXPIRED'), o('cheap', 'c', 100), o('f', 'feat', 300)];
      expect(rank(moved, ['feat'])).toEqual(['cheap', 'f', 'sub', 'exp']);
    });
  });
});
