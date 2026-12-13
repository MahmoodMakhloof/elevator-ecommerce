import { DEFAULT_MARKET_SETTINGS, parseCountryModes, parseMarketSettings } from './market-phase';
import { anonymousLabel, anonymousNumbers, chatOpenFor, findLeaks, managedOfferView, offerContactKinds, requestMode, resolveMarketMode, scanManagedText } from './managed-market';

describe('market mode resolver', () => {
  it('is OPEN unless the country is explicitly MANAGED', () => {
    expect(resolveMarketMode({ mode: {} }, 'EG')).toBe('OPEN');
    expect(resolveMarketMode({ mode: { EG: 'MANAGED' } }, 'EG')).toBe('MANAGED');
    expect(resolveMarketMode({ mode: { EG: 'MANAGED' } }, 'eg')).toBe('MANAGED');
    expect(resolveMarketMode({ mode: { EG: 'MANAGED' } }, 'SA')).toBe('OPEN');
    expect(resolveMarketMode({ mode: { EG: 'OPEN' } }, 'EG')).toBe('OPEN');
  });

  it('a stored request keeps its own mode; rows from before the column read as OPEN', () => {
    expect(requestMode({ mode: 'MANAGED' })).toBe('MANAGED');
    expect(requestMode({ mode: 'OPEN' })).toBe('OPEN');
    expect(requestMode({})).toBe('OPEN');
    expect(requestMode({ mode: 'whatever' })).toBe('OPEN');
  });

  it('parses the setting defensively', () => {
    expect(parseCountryModes('{"eg":"managed","SA":"OPEN","KW":"x","EGY":"MANAGED"}')).toEqual({ EG: 'MANAGED', SA: 'OPEN' });
    expect(parseCountryModes('garbage')).toEqual({});
    expect(parseCountryModes(undefined)).toEqual({});
    expect(parseMarketSettings({}).mode).toEqual({});
    expect(parseMarketSettings({ 'market.mode': '{"EG":"MANAGED"}' }).mode).toEqual({ EG: 'MANAGED' });
  });

  it('chat defaults on and switches off; only managed requests have one', () => {
    expect(DEFAULT_MARKET_SETTINGS.chatEnabled).toBe(true);
    expect(parseMarketSettings({ 'market.chat.enabled': '0' }).chatEnabled).toBe(false);
    expect(parseMarketSettings({ 'market.chat.enabled': '1' }).chatEnabled).toBe(true);
    expect(chatOpenFor({ chatEnabled: true }, { mode: 'MANAGED' })).toBe(true);
    expect(chatOpenFor({ chatEnabled: false }, { mode: 'MANAGED' })).toBe(false);
    expect(chatOpenFor({ chatEnabled: true }, { mode: 'OPEN' })).toBe(false);
    expect(parseMarketSettings({ 'market.chat.maskFlagThreshold': '5', 'market.chat.messagesPerMinute': '999' })).toMatchObject({ chatMaskFlagThreshold: 5, chatMessagesPerMinute: 20 });
  });
});

describe('anonymous labels', () => {
  const t0 = new Date('2026-12-01T10:00:00Z').getTime();
  const at = (min: number) => new Date(t0 + min * 60_000);

  it('numbers offers by first-offer order, ties broken by id', () => {
    const n = anonymousNumbers([
      { id: 'c', createdAt: at(20) },
      { id: 'a', createdAt: at(0) },
      { id: 'b', createdAt: at(0) },
    ]);
    expect([n.get('a'), n.get('b'), n.get('c')]).toEqual([1, 2, 3]);
  });

  it('is stable: a later offer never renumbers the earlier ones, whatever the input order', () => {
    const base = [
      { id: 'x', createdAt: at(0) },
      { id: 'y', createdAt: at(5) },
    ];
    const before = anonymousNumbers(base);
    const after = anonymousNumbers([{ id: 'z', createdAt: at(9) }, ...base].reverse());
    expect(after.get('x')).toBe(before.get('x'));
    expect(after.get('y')).toBe(before.get('y'));
    expect(after.get('z')).toBe(3);
  });

  it('formats Arabic first, English on request', () => {
    expect(anonymousLabel(3, 'ar')).toBe('تاجر #3');
    expect(anonymousLabel(3, 'en')).toBe('Trader #3');
  });
});

describe('managed offer view (customer side)', () => {
  const offer = {
    id: 'o1',
    requestId: 'r1',
    traderId: 'TRADER-REAL-ID',
    status: 'ACTIVE',
    options: [{ label: 'أصلي واتساب 01012345678', price: 4500 }],
    minPrice: 4500,
    currency: 'EGP',
    origin: 'تركي',
    warrantyMonths: 6,
    deliveryDays: 2,
    note: 'كلمني على 01012345678 او ahmed@mail.com',
    validUntil: new Date('2026-12-20'),
    lineItems: null,
    proPrice: false,
    priceUpdatedAt: null,
    createdAt: new Date('2026-12-01'),
    updatedAt: new Date('2026-12-01'),
    // internals that must never come out
    isAgent: true,
    attachment: { url: '/api/v1/market/files/secret.pdf', name: 'شركة النور.pdf' },
    source: 'TRADER',
    costAmount: 1,
    trader: { companyName: 'شركة النور للمصاعد', phone: '+201099998888', logo: '/logo.png', id: 'TRADER-REAL-ID' },
  };
  const view = managedOfferView(offer, {
    no: 2,
    locale: 'ar',
    trader: { isVerified: true },
    previousMinPrice: null,
    figures: { total: 4500, linesSum: null, discount: 0, coverage: { priced: 1, of: 1, full: true } },
    thread: null,
    chatOpen: true,
    lineItems: null,
  });

  it('shows the content under the anonymous label with «موثّق» as a boolean', () => {
    expect(view.anonymousLabel).toBe('تاجر #2');
    expect(view.verified).toBe(true);
    expect(view.minPrice).toBe(4500);
    expect(view.deliveryDays).toBe(2);
    expect(view.warrantyMonths).toBe(6);
    expect(view.origin).toBe('تركي');
  });

  it('masks contact details in every free-text field', () => {
    expect(view.note).not.toMatch(/0101|mail/);
    expect(view.options[0].label).not.toMatch(/0101/);
    expect(view.note).toContain('[محجوب]');
  });

  it('leaks nothing that identifies the trader', () => {
    expect(findLeaks(view, ['TRADER-REAL-ID', 'شركة النور', '01099998888', '+201099998888', 'logo.png', 'secret.pdf', 'isAgent', 'costAmount', '01012345678', 'ahmed@mail.com'])).toEqual([]);
    expect(Object.keys(view)).not.toEqual(expect.arrayContaining(['traderId', 'trader', 'attachment', 'source']));
  });
});

describe('offer free-text scan', () => {
  it('reports what was masked, once per kind', () => {
    expect(scanManagedText('تمام').masked).toBe(false);
    expect(scanManagedText(null)).toEqual({ text: null, masked: false, kinds: [] });
    expect(offerContactKinds({ note: 'واتساب 01012345678', origin: 'x@y.com', options: [{ label: 'a', price: 1 }] }).sort()).toEqual(['email', 'phone', 'platform']);
    expect(offerContactKinds({ note: 'جودة عالية، ضمان سنة' })).toEqual([]);
  });
});
