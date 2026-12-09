import { DEFAULT_MARKET_SETTINGS, parseCountryFlags, parseCountryPercents, parseCountryPhones, parseMarketSettings } from './market-phase';
import {
  MONTRA_TRADER_ID,
  NOT_CANCELLED_DEAL,
  montraDealLocked,
  traderDealAmount,
  canMoveFulfilment,
  conciergeEnabled,
  defaultMarginPercent,
  montraContact,
  montraTraderCard,
  priceConciergeOffer,
  traderOwnOffer,
  weekStart,
  weeklyShare,
  weeklyWindowStart,
  withoutInternals,
} from './concierge-offers';

const price = (o: Partial<Parameters<typeof priceConciergeOffer>[0]> = {}) =>
  priceConciergeOffer({ display: 'MONTRA', price: 1000, defaultPercent: 10, decimals: 2, ...o });

describe('country settings parsers', () => {
  it('flags: only true-ish values of valid codes survive, codes upper-cased', () => {
    expect(parseCountryFlags('{"eg":true,"SA":"1","KW":false,"XX1":true,"AE":"no"}')).toEqual({ EG: true, SA: true });
    expect(parseCountryFlags('not json')).toEqual({});
    expect(parseCountryFlags('[1]')).toEqual({});
    expect(parseCountryFlags(undefined)).toEqual({});
    expect(parseCountryFlags({ eg: true })).toEqual({ EG: true });
  });
  it('percents: 0..100, two decimals, garbage dropped', () => {
    expect(parseCountryPercents('{"eg":10,"SA":"7.555","KW":-1,"AE":101,"QA":"x"}')).toEqual({ EG: 10, SA: 7.56 });
    expect(parseCountryPercents('{"EG":0}')).toEqual({ EG: 0 });
    expect(parseCountryPercents('oops')).toEqual({});
  });
  it('phones: normalised to +digits, bad ones dropped', () => {
    expect(parseCountryPhones('{"eg":"+20 100 000-0000","SA":"966500000000","KW":"12","AE":"javascript:1"}')).toEqual({ EG: '+201000000000', SA: '+966500000000' });
    expect(parseCountryPhones(undefined)).toEqual({});
  });
  it('the market settings carry them, defaults are off / empty', () => {
    expect(DEFAULT_MARKET_SETTINGS.conciergeEnabled).toEqual({});
    const s = parseMarketSettings({ 'market.concierge.enabled': '{"EG":true}', 'market.concierge.marginPercent': '{"EG":12}', 'market.concierge.contactPhone': '{"EG":"+201000000000"}' });
    expect(conciergeEnabled(s, 'eg')).toBe(true);
    expect(conciergeEnabled(s, 'SA')).toBe(false);
    expect(defaultMarginPercent(s, 'EG')).toBe(12);
    expect(defaultMarginPercent(s, 'SA')).toBeNull();
    expect(montraContact(s, 'EG')).toEqual({ phone: '+201000000000', whatsappUrl: 'https://wa.me/201000000000' });
    expect(montraContact(s, 'SA')).toBeNull();
  });
});

describe('priceConciergeOffer', () => {
  it('a trader-named offer is the trader price with no cost or margin', () => {
    expect(price({ display: 'TRADER', price: 850.5 })).toEqual({ ok: true, price: 850.5, cost: null, sell: null, margin: null });
  });
  it('a Montra offer adds the default percent to the cost', () => {
    expect(price()).toEqual({ ok: true, price: 1100, cost: 1000, sell: 1100, margin: 100 });
  });
  it('the admin percent beats the country default; 0 percent is allowed (no margin)', () => {
    expect(price({ marginPercent: 25 })).toMatchObject({ sell: 1250, margin: 250 });
    expect(price({ marginPercent: 0 })).toMatchObject({ sell: 1000, margin: 0 });
  });
  it('an explicit sell price beats any percent', () => {
    expect(price({ sellPrice: 1333, marginPercent: 5 })).toMatchObject({ price: 1333, cost: 1000, sell: 1333, margin: 333 });
  });
  it('no percent anywhere needs an explicit margin', () => {
    expect(price({ defaultPercent: null })).toEqual({ ok: false, code: 'MARGIN_REQUIRED' });
    expect(price({ defaultPercent: null, sellPrice: 1200 })).toMatchObject({ ok: true, margin: 200 });
  });
  it('never sells below cost, never a non-positive price or a silly percent', () => {
    expect(price({ sellPrice: 900 })).toEqual({ ok: false, code: 'SELL_BELOW_COST' });
    expect(price({ price: 0 })).toEqual({ ok: false, code: 'NO_PRICE' });
    expect(price({ price: Number.NaN })).toEqual({ ok: false, code: 'NO_PRICE' });
    expect(price({ sellPrice: -5 })).toEqual({ ok: false, code: 'NO_PRICE' });
    expect(price({ marginPercent: -1 })).toEqual({ ok: false, code: 'BAD_MARGIN' });
    expect(price({ marginPercent: 5000 })).toEqual({ ok: false, code: 'BAD_MARGIN' });
  });
  it('rounds to the currency decimals (KWD has three)', () => {
    expect(price({ price: 12.3456, decimals: 3, defaultPercent: 10 })).toMatchObject({ cost: 12.346, sell: 13.581, margin: 1.235 });
    expect(price({ price: 99.999, decimals: 0, defaultPercent: 10 })).toMatchObject({ cost: 100, sell: 110, margin: 10 });
  });
});

describe('fulfilment statuses', () => {
  it('walks PENDING_PICKUP → PICKED_UP → DELIVERED', () => {
    expect(canMoveFulfilment('PENDING_PICKUP', 'PICKED_UP')).toBe(true);
    expect(canMoveFulfilment('PICKED_UP', 'DELIVERED')).toBe(true);
    expect(canMoveFulfilment('PENDING_PICKUP', 'DELIVERED')).toBe(false);
  });
  it('cancels before delivery only; final states stay final', () => {
    expect(canMoveFulfilment('PENDING_PICKUP', 'CANCELLED')).toBe(true);
    expect(canMoveFulfilment('PICKED_UP', 'CANCELLED')).toBe(true);
    expect(canMoveFulfilment('DELIVERED', 'CANCELLED')).toBe(false);
    expect(canMoveFulfilment('CANCELLED', 'PICKED_UP')).toBe(false);
    expect(canMoveFulfilment(null, 'PICKED_UP')).toBe(false);
  });
});

describe('what each side may see', () => {
  const offer = {
    id: 'o1', traderId: 't1', minPrice: 1100, options: [{ label: '', price: 1100 }], note: 'n',
    source: 'CONCIERGE', createdByAdminId: 'a1', montraBranded: true, costAmount: 1000, sellAmount: 1100, marginAmount: 100,
  };
  it('withoutInternals removes every admin-only column and nothing else', () => {
    const v = withoutInternals(offer) as Record<string, unknown>;
    for (const k of ['source', 'createdByAdminId', 'montraBranded', 'costAmount', 'sellAmount', 'marginAmount']) expect(k in v).toBe(false);
    expect(v).toEqual({ id: 'o1', traderId: 't1', minPrice: 1100, options: [{ label: '', price: 1100 }], note: 'n' });
  });
  it('the trader sees the price they quoted, never the sell price or margin', () => {
    const v = traderOwnOffer(offer) as Record<string, any>;
    expect(v.minPrice).toBe(1000);
    expect(v.options).toEqual([{ label: '', price: 1000 }]);
    expect(JSON.stringify(v)).not.toContain('1100');
    expect(JSON.stringify(v)).not.toContain('marginAmount');
    expect(JSON.stringify(v)).not.toContain('CONCIERGE');
  });
  it('a trader-named concierge offer keeps its (the trader\'s) price, minus the internal columns', () => {
    const v = traderOwnOffer({ ...offer, montraBranded: false, costAmount: null, sellAmount: null, marginAmount: null, minPrice: 1000, options: [{ label: '', price: 1000 }] }) as Record<string, any>;
    expect(v.minPrice).toBe(1000);
    expect('source' in v).toBe(false);
  });
  it('the Montra card never carries a real id, logo, rating or contact', () => {
    const c = montraTraderCard('EG', 'ar');
    expect(c.id).toBe(MONTRA_TRADER_ID);
    expect(c.companyName).toBe('مونترا');
    expect(montraTraderCard('EG', 'en').companyName).toBe('Montra');
    expect(c.logo).toBeNull();
    expect('phone' in c).toBe(false);
  });
});

describe('weekly share of concierge offers', () => {
  it('weeks start on Monday (UTC)', () => {
    expect(weekStart(new Date('2026-12-10T12:00:00Z'))).toBe('2026-12-07'); // Thursday
    expect(weekStart(new Date('2026-12-07T00:00:00Z'))).toBe('2026-12-07');
    expect(weekStart(new Date('2026-12-13T23:59:59Z'))).toBe('2026-12-07'); // Sunday
  });
  it('counts offers and concierge offers per week, empty weeks included, oldest first', () => {
    const now = new Date('2026-12-10T12:00:00Z');
    const r = weeklyShare(
      [
        { createdAt: new Date('2026-12-08T10:00:00Z'), source: 'TRADER', montraBranded: false },
        { createdAt: new Date('2026-12-09T10:00:00Z'), source: 'CONCIERGE', montraBranded: true },
        { createdAt: new Date('2026-12-09T11:00:00Z'), source: 'CONCIERGE', montraBranded: false },
        { createdAt: new Date('2026-12-09T12:00:00Z'), source: 'TRADER', montraBranded: false },
        { createdAt: new Date('2026-11-24T12:00:00Z'), source: 'CONCIERGE', montraBranded: false },
        { createdAt: new Date('2025-01-01T12:00:00Z'), source: 'CONCIERGE', montraBranded: false },
      ],
      now,
      3,
    );
    expect(r.map((x) => x.week)).toEqual(['2026-11-23', '2026-11-30', '2026-12-07']);
    expect(r[0]).toMatchObject({ offers: 1, concierge: 1, sharePercent: 100 });
    expect(r[1]).toMatchObject({ offers: 0, concierge: 0, sharePercent: 0 });
    expect(r[2]).toMatchObject({ offers: 4, concierge: 2, montra: 1, sharePercent: 50 });
  });
  it('the window starts on the Monday of the oldest week and weeks are clamped to 1..52', () => {
    const now = new Date('2026-12-10T12:00:00Z');
    expect(weeklyWindowStart(now, 3).toISOString()).toBe('2026-11-23T00:00:00.000Z');
    expect(weeklyShare([], now, 0)).toHaveLength(12);
    expect(weeklyShare([], now, 999)).toHaveLength(52);
  });
});

describe('trader-facing deal helpers', () => {
  it('traderDealAmount: cost for a Montra deal, the amount otherwise', () => {
    expect(traderDealAmount({ source: 'CONCIERGE', amount: 1100, costAmount: 1000 })).toBe(1000);
    expect(traderDealAmount({ source: 'CONCIERGE', amount: 1100, costAmount: null })).toBeNull();
    expect(traderDealAmount({ source: 'PROMPT', amount: 900, costAmount: 1 })).toBe(900);
    expect(traderDealAmount({ source: 'PROMPT', amount: null })).toBeNull();
  });
  it('montraDealLocked: only a Montra deal picked up or delivered', () => {
    expect(montraDealLocked({ source: 'CONCIERGE', fulfilmentStatus: 'PICKED_UP' })).toBe(true);
    expect(montraDealLocked({ source: 'CONCIERGE', fulfilmentStatus: 'DELIVERED' })).toBe(true);
    expect(montraDealLocked({ source: 'CONCIERGE', fulfilmentStatus: 'PENDING_PICKUP' })).toBe(false);
    expect(montraDealLocked({ source: 'PROMPT', fulfilmentStatus: null })).toBe(false);
    expect(montraDealLocked(null)).toBe(false);
  });
  it('NOT_CANCELLED_DEAL keeps ordinary deals (NULL status) in', () => {
    expect(NOT_CANCELLED_DEAL.AND[0].OR).toEqual([{ fulfilmentStatus: null }, { fulfilmentStatus: { not: 'CANCELLED' } }]);
  });
});
