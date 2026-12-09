import { DEFAULT_MARKET_SETTINGS, parseMarketSettings } from './market-phase';
import { adjacentCategoryIds, nextWidenStep, widenCategoryFilter, widenDue, widenLimit, type WidenRequestState } from './market-widen';

const NOW = new Date('2026-12-09T12:00:00Z');
const min = (m: number) => new Date(NOW.getTime() - m * 60_000);
const S = DEFAULT_MARKET_SETTINGS;
const base = (o: Partial<WidenRequestState> = {}): WidenRequestState => ({
  status: 'OPEN',
  hiddenAt: null,
  expiresAt: new Date(NOW.getTime() + 3_600_000),
  offersCount: 0,
  widenSteps: 0,
  widenedAt: null,
  createdAt: min(61),
  ...o,
});

describe('widenDue', () => {
  it('defaults: first step after 60 min without 2 offers', () => {
    expect(widenDue(base(), S, NOW)).toBe(true);
    expect(widenDue(base({ createdAt: min(59) }), S, NOW)).toBe(false);
  });
  it('stops at enough offers, at the step cap, when disabled, and for closed/hidden/expired requests', () => {
    expect(widenDue(base({ offersCount: 2 }), S, NOW)).toBe(false);
    expect(widenDue(base({ offersCount: 1 }), S, NOW)).toBe(true);
    expect(widenDue(base({ widenSteps: 2 }), S, NOW)).toBe(false);
    expect(widenDue(base(), { ...S, widenEnabled: false }, NOW)).toBe(false);
    expect(widenDue(base({ status: 'CLOSED' }), S, NOW)).toBe(false);
    expect(widenDue(base({ hiddenAt: min(5) }), S, NOW)).toBe(false);
    expect(widenDue(base({ expiresAt: min(1) }), S, NOW)).toBe(false);
  });
  it('later steps count from the previous step', () => {
    expect(widenDue(base({ widenSteps: 1, widenedAt: min(30) }), S, NOW)).toBe(false);
    expect(widenDue(base({ widenSteps: 1, widenedAt: min(60) }), S, NOW)).toBe(true);
  });
  it('honours overridden settings', () => {
    const s = { ...S, widenAfterMinutes: 10, widenMinOffers: 3, widenMaxSteps: 1 };
    expect(widenDue(base({ createdAt: min(11), offersCount: 2 }), s, NOW)).toBe(true);
    expect(widenDue(base({ createdAt: min(11), widenSteps: 1 }), s, NOW)).toBe(false);
  });
  it('step numbering', () => {
    expect(nextWidenStep({ widenSteps: 0 })).toBe(1);
    expect(nextWidenStep({ widenSteps: 1 })).toBe(2);
  });
});

describe('adjacent categories', () => {
  const nodes = [
    { id: 'root', parentId: null },
    { id: 'a', parentId: 'root' },
    { id: 'b', parentId: 'root' }, // sibling of a
    { id: 'a1', parentId: 'a' }, // child of a
    { id: 'other', parentId: null },
  ];
  it('own + parent + siblings + children, nothing unrelated', () => {
    expect(adjacentCategoryIds(['a'], nodes).sort()).toEqual(['a', 'a1', 'b', 'root']);
  });
  it('a root category adds its children only', () => {
    expect(adjacentCategoryIds(['root'], nodes).sort()).toEqual(['a', 'b', 'root']);
  });
  it('step 1 uses the adjacent set, step 2 and category-less requests use no filter', () => {
    expect(widenCategoryFilter(1, ['a'], nodes)?.sort()).toEqual(['a', 'a1', 'b', 'root']);
    expect(widenCategoryFilter(2, ['a'], nodes)).toBeNull();
    expect(widenCategoryFilter(1, [], nodes)).toBeNull();
  });
});

describe('limits and settings', () => {
  it('extra traders are capped by the setting', () => {
    expect(widenLimit({ widenMaxExtraTraders: 15 })).toBe(15);
    expect(widenLimit({ widenMaxExtraTraders: 500 })).toBe(100);
  });
  it('parse: defaults, overrides, garbage and out-of-range fall back', () => {
    expect(parseMarketSettings({})).toMatchObject({ widenEnabled: true, widenAfterMinutes: 60, widenMinOffers: 2, widenMaxExtraTraders: 15, widenMaxSteps: 2 });
    expect(parseMarketSettings({ 'market.widenEnabled': '0', 'market.widenAfterMinutes': '30', 'market.widenMaxSteps': '3' })).toMatchObject({ widenEnabled: false, widenAfterMinutes: 30, widenMaxSteps: 3 });
    expect(parseMarketSettings({ 'market.widenAfterMinutes': '1', 'market.widenMaxSteps': 'x', 'market.widenMinOffers': '999' })).toMatchObject({ widenAfterMinutes: 60, widenMaxSteps: 2, widenMinOffers: 2 });
  });
});
