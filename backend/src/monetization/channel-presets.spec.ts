import { CHANNEL_PRESETS, OPEN_MARKET_PRESET, TECHNICIANS_PRESET, channelState, closeWrites, closedValue, findPreset, openWrites, sameValue } from './channel-presets';
import { SETTINGS_REGISTRY } from '../settings/settings-registry';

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
