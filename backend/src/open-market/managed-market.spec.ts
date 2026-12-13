import { BadRequestException } from '@nestjs/common';
import { ledgerKeys } from '../commissions/ledger-invariants';
import { costPriceHistory, montraTraderCard, priceConciergeOffer, traderOwnOffer, withoutInternals } from './concierge-offers';
import { DEFAULT_MARKET_SETTINGS, parseCountryModes, parseMarketSettings } from './market-phase';
import { assertManagedHasMargin } from './market-settings';
import {
  isManagedOffer,
  managedChargeKey,
  managedMoveBlocked,
  managedOfferColumns,
  paymentView,
  priceManagedOffer,
  refundDue,
  requestMode,
  resolveMarketMode,
  traderManagedDealView,
} from './managed-market';

const settings = (over: Partial<typeof DEFAULT_MARKET_SETTINGS> = {}) => ({ ...DEFAULT_MARKET_SETTINGS, ...over });

describe('market mode resolver', () => {
  it('is OPEN everywhere by default and for garbage', () => {
    expect(resolveMarketMode(DEFAULT_MARKET_SETTINGS, 'EG')).toBe('OPEN');
    expect(parseMarketSettings({}).mode).toEqual({});
    expect(parseMarketSettings({ 'market.mode': 'not json' }).mode).toEqual({});
    expect(parseCountryModes('[1,2]')).toEqual({});
  });

  it('is MANAGED only for a country that says so (case-insensitive code and value)', () => {
    const s = settings({ mode: parseCountryModes({ eg: 'managed', SA: 'OPEN', KW: 'weird', X: 'MANAGED' }) });
    expect(s.mode).toEqual({ EG: 'MANAGED', SA: 'OPEN' });
    expect(resolveMarketMode(s, 'eg')).toBe('MANAGED');
    expect(resolveMarketMode(s, 'SA')).toBe('OPEN');
    expect(resolveMarketMode(s, 'KW')).toBe('OPEN');
  });

  it('reads the mode stored on a request, OPEN for rows from before the column', () => {
    expect(requestMode({ mode: 'MANAGED' })).toBe('MANAGED');
    expect(requestMode({ mode: 'OPEN' })).toBe('OPEN');
    expect(requestMode({})).toBe('OPEN');
    expect(requestMode({ mode: null })).toBe('OPEN');
  });

  it('refuses a managed country without a margin, accepts it with one', () => {
    expect(() => assertManagedHasMargin({ EG: 'MANAGED' }, {})).toThrow(BadRequestException);
    try {
      assertManagedHasMargin({ EG: 'MANAGED', SA: 'OPEN' }, { SA: 5 });
    } catch (e) {
      expect((e as BadRequestException).getResponse()).toMatchObject({ code: 'MANAGED_NEEDS_MARGIN', countries: ['EG'] });
    }
    expect(() => assertManagedHasMargin({ EG: 'MANAGED' }, { EG: 0 })).not.toThrow();
    expect(() => assertManagedHasMargin({ EG: 'OPEN' }, {})).not.toThrow();
  });
});

describe('managed price and margin', () => {
  const s = settings({ conciergeMarginPercent: { EG: 12.5 } });

  it('is cost × (1 + margin%) rounded to the currency, the same rule as the concierge helper', () => {
    const p = priceManagedOffer(s, 'EG', 1000, 2);
    expect(p).toEqual({ ok: true, price: 1125, cost: 1000, sell: 1125, margin: 125 });
    for (const cost of [99.99, 1234.56, 7, 0.5, 15000.01]) {
      const a = priceManagedOffer(s, 'EG', cost, 2);
      const b = priceConciergeOffer({ display: 'MONTRA', price: cost, defaultPercent: 12.5, decimals: 2 });
      expect(a).toEqual(b);
    }
  });

  it('rounds to the country minor units (KWD 3, IQD 0)', () => {
    const kwd = priceManagedOffer(settings({ conciergeMarginPercent: { KW: 10 } }), 'KW', 12.345, 3);
    expect(kwd).toMatchObject({ ok: true, sell: 13.58, margin: 1.235 });
    const iqd = priceManagedOffer(settings({ conciergeMarginPercent: { IQ: 10 } }), 'IQ', 1005, 0);
    expect(iqd).toMatchObject({ ok: true, sell: 1106 });
  });

  it('fails without a margin or a price', () => {
    expect(priceManagedOffer(settings(), 'EG', 100, 2)).toEqual({ ok: false, code: 'MARGIN_REQUIRED' });
    expect(priceManagedOffer(s, 'EG', 0, 2)).toEqual({ ok: false, code: 'NO_PRICE' });
    expect(priceManagedOffer(s, 'EG', -5, 2)).toEqual({ ok: false, code: 'NO_PRICE' });
    expect(priceManagedOffer(settings({ conciergeMarginPercent: { EG: 0 } }), 'EG', 100, 2)).toMatchObject({ ok: true, sell: 100, margin: 0 });
  });

  it('stores the customer price on the public columns and the trader price on the admin-only ones', () => {
    const p = priceManagedOffer(s, 'EG', 1000, 2);
    if (p.ok === false) throw new Error('priced');
    const cols = managedOfferColumns(p);
    expect(cols).toMatchObject({ minPrice: 1125, montraBranded: true, costAmount: 1000, sellAmount: 1125, marginAmount: 125 });
    expect(cols.options).toEqual([{ label: '', price: 1125 }]);
  });
});

describe('managed offers and identity', () => {
  it('a trader offer on a managed request is branded; a concierge offer is not "managed"', () => {
    expect(isManagedOffer({ source: 'TRADER', montraBranded: true })).toBe(true);
    expect(isManagedOffer({ source: 'TRADER', montraBranded: false })).toBe(false);
    expect(isManagedOffer({ source: 'CONCIERGE', montraBranded: true })).toBe(false);
  });

  it('the customer card carries no trader id, slug, phone, rating or logo', () => {
    const card = montraTraderCard('EG', 'ar');
    expect(card.id).toBe('montra');
    expect(JSON.stringify(card)).not.toMatch(/slug|phone|whatsapp/i);
    expect(card).toMatchObject({ rating: 0, ratingCount: 0, logo: null, companyName: 'مونترا' });
  });

  it('strips the admin-only columns from what the customer reads', () => {
    const row = { id: 'o1', source: 'TRADER', montraBranded: true, costAmount: 100, sellAmount: 112, marginAmount: 12, createdByAdminId: null, minPrice: 112 };
    const out = withoutInternals(row) as Record<string, unknown>;
    expect(Object.keys(out).sort()).toEqual(['id', 'minPrice']);
  });

  it('shows the trader their own price and their own price history, never the customer price or the margin', () => {
    const row = {
      id: 'o1',
      source: 'TRADER',
      montraBranded: true,
      costAmount: 100,
      sellAmount: 112,
      marginAmount: 12,
      minPrice: 112,
      options: [{ label: '', price: 112 }],
      priceHistory: [
        { at: '2026-12-01T10:00:00Z', minPrice: 224, options: [{ label: '', price: 224 }], cost: { minPrice: 200, options: [{ label: '', price: 200 }] } },
        { at: '2026-12-02T10:00:00Z', minPrice: 140, options: [{ label: '', price: 140 }] },
      ],
    };
    const own = traderOwnOffer(row) as Record<string, unknown>;
    expect(own.minPrice).toBe(100);
    expect(own.options).toEqual([{ label: '', price: 100 }]);
    expect(own).not.toHaveProperty('sellAmount');
    expect(own).not.toHaveProperty('marginAmount');
    expect(own.priceHistory).toEqual([{ at: '2026-12-01T10:00:00Z', minPrice: 200, options: [{ label: '', price: 200 }] }]);
    expect(JSON.stringify(own)).not.toMatch(/224|112|140/);
  });

  it('a history snapshot without the trader price is dropped, not leaked', () => {
    expect(costPriceHistory([{ at: 'x', minPrice: 9, options: [] }])).toEqual([]);
    expect(costPriceHistory(null)).toEqual([]);
  });
});

describe('managed payment and fulfilment rules', () => {
  it('maps the invoice status to what the customer reads', () => {
    expect(paymentView(null).status).toBe('UNPAID');
    expect(paymentView({ status: 'PENDING' }).status).toBe('UNPAID');
    expect(paymentView({ status: 'RECEIPT_SUBMITTED', method: 'BANK_TRANSFER' })).toMatchObject({ status: 'RECEIPT_SUBMITTED', method: 'BANK_TRANSFER' });
    expect(paymentView({ status: 'CONFIRMED', method: 'WALLET' }).status).toBe('PAID');
    expect(paymentView({ status: 'CANCELLED' }).status).toBe('VOID');
    expect(paymentView({ status: 'VOID' }).status).toBe('VOID');
  });

  it('pickup and delivery need the customer paid; cancelling never does; plain concierge deals are untouched', () => {
    expect(managedMoveBlocked({ managed: true, paymentStatus: 'UNPAID' }, 'PICKED_UP')).toBe('PAYMENT_REQUIRED');
    expect(managedMoveBlocked({ managed: true, paymentStatus: 'UNPAID' }, 'DELIVERED')).toBe('PAYMENT_REQUIRED');
    expect(managedMoveBlocked({ managed: true, paymentStatus: 'PAID' }, 'PICKED_UP')).toBeNull();
    expect(managedMoveBlocked({ managed: true, paymentStatus: 'UNPAID' }, 'CANCELLED')).toBeNull();
    expect(managedMoveBlocked({ managed: false, paymentStatus: null }, 'PICKED_UP')).toBeNull();
  });

  it('flags a paid order that was cancelled for a refund', () => {
    expect(refundDue({ managed: true, paymentStatus: 'PAID', fulfilmentStatus: 'CANCELLED' })).toBe(true);
    expect(refundDue({ managed: true, paymentStatus: 'VOID', fulfilmentStatus: 'CANCELLED' })).toBe(false);
    expect(refundDue({ managed: false, paymentStatus: 'PAID', fulfilmentStatus: 'CANCELLED' })).toBe(false);
  });

  it('gives the trader their own amount and payable status, never the customer price', () => {
    const base = { fulfilmentStatus: 'PENDING_PICKUP', paymentStatus: 'PAID', costAmount: 100, currency: 'EGP', payableBookedAt: null };
    const v = traderManagedDealView(base);
    expect(v).toMatchObject({ managed: true, amount: 100, customerPaid: true, payable: 'PENDING_DELIVERY' });
    expect(JSON.stringify(v)).not.toMatch(/sell|margin/i);
    expect(traderManagedDealView({ ...base, fulfilmentStatus: 'DELIVERED', payableBookedAt: new Date() }).payable).toBe('BOOKED');
    expect(traderManagedDealView({ ...base, fulfilmentStatus: 'CANCELLED' }).payable).toBe('NONE');
  });

  it('keys are exactly-once shaped', () => {
    expect(ledgerKeys.managedDealPayable('d1')).toBe('DEPOSIT_PAYABLE:managed:d1');
    expect(managedChargeKey('d1', 'o1', 0)).toBe('MANAGED_DEAL:d1:o1:0');
    expect(managedChargeKey('d1', 'o1', 1)).not.toBe(managedChargeKey('d1', 'o1', 0));
  });
});
