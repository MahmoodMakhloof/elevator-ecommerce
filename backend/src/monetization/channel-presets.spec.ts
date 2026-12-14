import { CHANNELS_WITHOUT_PAID_MODE, CHANNEL_PRESETS, CONTRACTS_PRESET, OPEN_MARKET_PRESET, PROVIDER_SUBSCRIPTION_PRESET, TENDERS_PRESET, USED_PRESET, TECHNICIANS_PRESET, channelState, closeWrites, closedValue, findPreset, openWrites, sameValue } from './channel-presets';
import { SETTINGS_REGISTRY } from '../settings/settings-registry';
import { PROFIT_SWITCH_KEYS } from './profit-switch-rules';

describe('channel presets', () => {
  it('only reference registry keys', () => {
    const known = new Set(SETTINGS_REGISTRY.map((d) => d.key));
    for (const p of CHANNEL_PRESETS) {
      for (const s of p.switches) expect(known.has(s.key)).toBe(true);
      for (const k of p.configKeys) expect(known.has(k)).toBe(true);
    }
  });

  it('technicians preset: OPEN = OFFERS + no commission + direct cash, CLOSED = INSTANT + commission + through Montra', () => {
    const J = 'services.jobPayment';
    expect(findPreset('technicians')).toBe(TECHNICIANS_PRESET);
    expect(channelState(TECHNICIANS_PRESET, { 'services.dispatchMode': 'OFFERS', 'services.jobCommissionEnabled': '0', [J]: 'DIRECT_CASH' })).toBe('OPEN');
    expect(channelState(TECHNICIANS_PRESET, { 'services.dispatchMode': 'instant', 'services.jobCommissionEnabled': '1', [J]: 'THROUGH_MONTRA' })).toBe('CLOSED');
    expect(channelState(TECHNICIANS_PRESET, { 'services.dispatchMode': 'instant', 'services.jobCommissionEnabled': '1', [J]: 'DIRECT_CASH' })).toBe('PARTIAL');
    expect(channelState(TECHNICIANS_PRESET, { 'services.dispatchMode': 'instant', 'services.jobCommissionEnabled': '0', [J]: 'THROUGH_MONTRA' })).toBe('PARTIAL');
  });

  it('close / open writes (the percent is config: close turns the switch on, reopen turns it off; payment follows)', () => {
    expect(closeWrites(TECHNICIANS_PRESET, {})).toEqual([
      { key: 'services.dispatchMode', value: 'INSTANT' },
      { key: 'services.jobCommissionEnabled', value: '1' },
      { key: 'services.jobPayment', value: 'THROUGH_MONTRA' },
    ]);
    expect(openWrites(TECHNICIANS_PRESET)).toEqual([
      { key: 'services.dispatchMode', value: 'OFFERS' },
      { key: 'services.jobCommissionEnabled', value: '0' },
      { key: 'services.jobPayment', value: 'DIRECT_CASH' },
    ]);
  });

  it('a closed value can come from a config key', () => {
    const sw = { key: 'a.b', open: '0', closed: { fromConfig: 'a.percent' } };
    expect(closedValue(sw, { 'a.percent': ' 7 ' })).toBe('7');
  });

  it('sameValue treats boolean spellings alike', () => {
    expect(sameValue('1', 'true')).toBe(true);
    expect(sameValue('0', '')).toBe(true);
    expect(sameValue('1', '0')).toBe(false);
    expect(sameValue('OFFERS', 'offers')).toBe(true);
  });

  it('closing is blocked with no instant supply, a zero commission percent or no payment details; non-EGP countries only warn', () => {
    const pct = { 'services.jobCommissionPercent': '5' };
    const ready = { instantSupply: 3, paymentDetailsConfigured: true };
    expect(TECHNICIANS_PRESET.closePreconditions(pct, { ...ready, instantSupply: 0 }).map((p) => p.code)).toEqual(['NO_INSTANT_SUPPLY']);
    expect(TECHNICIANS_PRESET.closePreconditions(pct, ready)).toEqual([]);
    expect(TECHNICIANS_PRESET.closePreconditions({}, ready).map((p) => p.code)).toEqual(['COMMISSION_PERCENT_ZERO']);
    expect(TECHNICIANS_PRESET.closePreconditions({ 'services.jobCommissionPercent': '0' }, { ...ready, instantSupply: 0 }).map((p) => p.code).sort()).toEqual(['COMMISSION_PERCENT_ZERO', 'NO_INSTANT_SUPPLY']);
    const noBank = TECHNICIANS_PRESET.closePreconditions(pct, { ...ready, paymentDetailsConfigured: false });
    expect(noBank.map((p) => [p.code, p.severity])).toEqual([['PAYMENT_DETAILS_MISSING', 'BLOCK']]);
    const foreign = TECHNICIANS_PRESET.closePreconditions(pct, { ...ready, nonEgpCountries: ['SA'] });
    expect(foreign.map((p) => [p.code, p.severity])).toEqual([['NON_EGP_ONLY', 'WARN']]);
    expect(foreign[0].messageAr).toContain('SA');
  });
});

describe('openMarket preset (market ↔ managed)', () => {
  it('CLOSE = managed mode + the configured percent; REOPEN = open + 0', () => {
    expect(findPreset('openMarket')).toBe(OPEN_MARKET_PRESET);
    expect(closeWrites(OPEN_MARKET_PRESET, { 'market.managed.closeCommissionPercent': '2.5' })).toEqual([
      { key: 'market.mode', value: '{"EG":"MANAGED"}' },
      { key: 'market.managed.payment.enabled', value: '1' },
      { key: 'market.managed.commissionPercent', value: '2.5' },
    ]);
    expect(openWrites(OPEN_MARKET_PRESET)).toEqual([
      { key: 'market.mode', value: '{"EG":"OPEN"}' },
      { key: 'market.managed.payment.enabled', value: '1' },
      { key: 'market.managed.commissionPercent', value: '0' },
    ]);
  });
  it('reads the state: an empty or OPEN mode map is OPEN, spacing and key order do not matter', () => {
    const base = { 'market.managed.payment.enabled': '1', 'market.managed.commissionPercent': '0' };
    expect(channelState(OPEN_MARKET_PRESET, { ...base, 'market.mode': '{}' })).toBe('OPEN');
    expect(channelState(OPEN_MARKET_PRESET, { ...base, 'market.mode': '{ "eg": "open" }' })).toBe('OPEN');
    const closed = { 'market.mode': '{ "EG" : "MANAGED" }', 'market.managed.payment.enabled': 'true', 'market.managed.commissionPercent': '2.5', 'market.managed.closeCommissionPercent': '2.5' };
    expect(channelState(OPEN_MARKET_PRESET, closed)).toBe('CLOSED');
    expect(channelState(OPEN_MARKET_PRESET, { ...base, 'market.managed.closeCommissionPercent': '2.5', 'market.mode': '{"EG":"MANAGED"}' })).toBe('PARTIAL');
  });
  it('closing needs payment details and a percent above zero', () => {
    const codes = (eff: Record<string, string>, facts: { paymentDetailsConfigured?: boolean }) => OPEN_MARKET_PRESET.closePreconditions(eff, facts).map((p) => p.code).sort();
    expect(codes({}, { paymentDetailsConfigured: false })).toEqual(['NO_COMMISSION_PERCENT', 'NO_PAYMENT_DETAILS']);
    expect(codes({ 'market.managed.closeCommissionPercent': '2' }, { paymentDetailsConfigured: true })).toEqual([]);
    expect(codes({ 'market.managed.closeCommissionPercent': '0' }, { paymentDetailsConfigured: true })).toEqual(['NO_COMMISSION_PERCENT']);
  });
});

describe('used / tenders / contracts / providerSubscription presets', () => {
  const codes = (p: { closePreconditions: (e: any, f: any) => Array<{ code: string }> }, eff: Record<string, string>) => p.closePreconditions(eff, {}).map((x) => x.code).sort();

  it('used: featuring needs a price and at least one day', () => {
    expect(closeWrites(USED_PRESET, {})).toEqual([{ key: 'usedMarket.featuredEnabled', value: '1' }]);
    expect(openWrites(USED_PRESET)).toEqual([{ key: 'usedMarket.featuredEnabled', value: '0' }]);
    expect(codes(USED_PRESET, { 'usedMarket.featuredPrice': '0', 'usedMarket.featuredDays': '0' })).toEqual(['FEATURED_DAYS_MISSING', 'FEATURED_PRICE_ZERO']);
    expect(codes(USED_PRESET, { 'usedMarket.featuredPrice': '50', 'usedMarket.featuredDays': '7' })).toEqual([]);
  });

  it('tenders: only the entry fee flips (never the creation fee), the closed value comes from config', () => {
    expect(TENDERS_PRESET.switches.map((s) => s.key)).toEqual(['tenders.entryFee']);
    expect(closeWrites(TENDERS_PRESET, { 'tenders.closeEntryFee': '25' })).toEqual([{ key: 'tenders.entryFee', value: '25' }]);
    expect(openWrites(TENDERS_PRESET)).toEqual([{ key: 'tenders.entryFee', value: '0' }]);
    expect(channelState(TENDERS_PRESET, { 'tenders.entryFee': '0', 'tenders.closeEntryFee': '25' })).toBe('OPEN');
    expect(channelState(TENDERS_PRESET, { 'tenders.entryFee': '25', 'tenders.closeEntryFee': '25' })).toBe('CLOSED');
    expect(channelState(TENDERS_PRESET, { 'tenders.entryFee': '10', 'tenders.closeEntryFee': '25' })).toBe('PARTIAL');
    expect(codes(TENDERS_PRESET, { 'tenders.closeEntryFee': '0' })).toEqual(['ENTRY_FEE_ZERO']);
    expect(codes(TENDERS_PRESET, { 'tenders.closeEntryFee': '25' })).toEqual([]);
  });

  it('contracts: billing needs a commission percent above zero', () => {
    expect(closeWrites(CONTRACTS_PRESET, {})).toEqual([{ key: 'providers.contractBilling', value: '1' }]);
    expect(codes(CONTRACTS_PRESET, { 'providers.contractCommissionPercent': '0' })).toEqual(['CONTRACT_COMMISSION_ZERO']);
    expect(codes(CONTRACTS_PRESET, { 'providers.contractCommissionPercent': '5' })).toEqual([]);
  });

  it('providerSubscription: needs a monthly price for at least one country', () => {
    expect(closeWrites(PROVIDER_SUBSCRIPTION_PRESET, {})).toEqual([{ key: 'providers.phase', value: 'SUBSCRIPTION' }]);
    expect(channelState(PROVIDER_SUBSCRIPTION_PRESET, { 'providers.phase': 'OPEN' })).toBe('OPEN');
    expect(codes(PROVIDER_SUBSCRIPTION_PRESET, { 'providers.subscriptionPrices': '{}' })).toEqual(['SUBSCRIPTION_PRICE_MISSING']);
    expect(codes(PROVIDER_SUBSCRIPTION_PRESET, { 'providers.subscriptionPrices': '{"EG":300}' })).toEqual([]);
  });

  it('every preset switch key is a real profit switch (or the technician/market config switches), channels are unique, tenders.creationFee stays out', () => {
    const switchKeys = CHANNEL_PRESETS.flatMap((p) => p.switches.map((s) => s.key));
    expect(switchKeys).not.toContain('tenders.creationFee');
    expect(new Set(CHANNEL_PRESETS.map((p) => p.channel)).size).toBe(CHANNEL_PRESETS.length);
    for (const key of ['usedMarket.featuredEnabled', 'tenders.entryFee', 'providers.contractBilling', 'providers.phase']) {
      expect(PROFIT_SWITCH_KEYS as readonly string[]).toContain(key);
    }
    expect(CHANNELS_WITHOUT_PAID_MODE.map((c) => c.channel)).toEqual(expect.arrayContaining(['cabin', 'store']));
    // A channel with no paid mode is never also a preset.
    for (const c of CHANNELS_WITHOUT_PAID_MODE) expect(CHANNEL_PRESETS.map((p) => p.channel)).not.toContain(c.channel);
  });
});
