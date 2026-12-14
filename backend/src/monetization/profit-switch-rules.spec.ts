import { SETTINGS_REGISTRY } from '../settings/settings-registry';
import {
  K,
  PROFIT_SWITCH_KEYS,
  SWITCH_PLAN,
  hasFeaturedPrice,
  hasSubscriptionPrice,
  isSwitchOn,
  newlyClosed,
  newlyOpened,
  prerequisiteProblems,
} from './profit-switch-rules';

/** The registry defaults: every switch off, every price map empty. */
const defaults = () => {
  const out: Record<string, string> = {};
  for (const d of SETTINGS_REGISTRY) out[d.key] = d.defaultValue ?? '';
  return out;
};

describe('the ten profit switches', () => {
  it('are exactly the registry entries marked profitSwitch', () => {
    const marked = SETTINGS_REGISTRY.filter((d) => d.profitSwitch).map((d) => d.key).sort();
    expect([...PROFIT_SWITCH_KEYS].sort()).toEqual(marked);
    expect(marked).toHaveLength(10);
  });

  it('are all off by default and the defaults pass the prerequisite check (no invented prices)', () => {
    const eff = defaults();
    for (const p of SWITCH_PLAN) expect(isSwitchOn(p.key, eff, p.target)).toBe(false);
    expect(prerequisiteProblems(eff)).toEqual([]);
    expect(eff[K.marketSubscriptionPrices]).toBe('{}');
    expect(eff[K.providersSubscriptionPrices]).toBe('{}');
    expect(eff[K.marketFeaturedPrices]).toBe('{}');
    expect(eff[K.usedFeaturedPrice]).toBe('0');
  });

  it('every plan entry names a real switch and a recommended step; creation fee is the one not recommended', () => {
    for (const p of SWITCH_PLAN) expect(PROFIT_SWITCH_KEYS).toContain(p.key);
    expect(SWITCH_PLAN.filter((p) => p.step === 0).map((p) => p.id)).toEqual(['tenders.creationFee']);
    const step = (id: string) => SWITCH_PLAN.find((p) => p.id === id)!.step;
    // decision 2: entry fee + featured first, providers next, quota, subscription ranking last
    expect(step('tenders.entryFee')).toBe(1);
    expect(step('market.featuredEnabled')).toBe(1);
    expect(step('providers.phase')).toBeGreaterThan(step('market.featuredEnabled'));
    expect(step('market.phase:QUOTA')).toBeGreaterThan(step('providers.phase'));
    expect(step('market.phase:SUBSCRIPTION')).toBeGreaterThan(step('market.phase:QUOTA'));
  });
});

describe('price maps', () => {
  it('a subscription map needs at least one positive 2-letter country', () => {
    expect(hasSubscriptionPrice('{}')).toBe(false);
    expect(hasSubscriptionPrice('')).toBe(false);
    expect(hasSubscriptionPrice('not json')).toBe(false);
    expect(hasSubscriptionPrice('[1,2]')).toBe(false);
    expect(hasSubscriptionPrice('{"EG":0}')).toBe(false);
    expect(hasSubscriptionPrice('{"EG":-5}')).toBe(false);
    expect(hasSubscriptionPrice('{"EGYPT":300}')).toBe(false);
    expect(hasSubscriptionPrice('{"EG":"abc"}')).toBe(false);
    expect(hasSubscriptionPrice('{"EG":300}')).toBe(true);
    expect(hasSubscriptionPrice('{"eg":"300"}')).toBe(true);
  });

  it('a featured map accepts a country price or a per-category price, nothing else', () => {
    expect(hasFeaturedPrice('{}')).toBe(false);
    expect(hasFeaturedPrice('{"EG":{"*":0}}')).toBe(false);
    expect(hasFeaturedPrice('{"EG":{"*":300}}')).toBe(true);
  });
});

describe('prerequisites: a switch is never on with no way to pay', () => {
  it('refuses QUOTA and SUBSCRIPTION in the open market with an empty price map', () => {
    for (const phase of ['QUOTA', 'SUBSCRIPTION']) {
      const p = prerequisiteProblems({ ...defaults(), [K.marketPhase]: phase });
      expect(p.map((x) => x.switchKey)).toEqual([K.marketPhase]);
    }
    expect(prerequisiteProblems({ ...defaults(), [K.marketPhase]: 'QUOTA', [K.marketSubscriptionPrices]: '{"EG":500}' })).toEqual([]);
  });

  it('refuses provider SUBSCRIPTION with an empty price map', () => {
    expect(prerequisiteProblems({ ...defaults(), [K.providersPhase]: 'SUBSCRIPTION' })).toHaveLength(1);
    expect(prerequisiteProblems({ ...defaults(), [K.providersPhase]: 'SUBSCRIPTION', [K.providersSubscriptionPrices]: '{"EG":300}' })).toEqual([]);
  });

  it('refuses featured traders without a price, and the used-market featured without a price or duration', () => {
    expect(prerequisiteProblems({ ...defaults(), [K.marketFeaturedEnabled]: '1' })).toHaveLength(1);
    expect(prerequisiteProblems({ ...defaults(), [K.marketFeaturedEnabled]: '1', [K.marketFeaturedPrices]: '{"EG":{"*":300}}' })).toEqual([]);
    expect(prerequisiteProblems({ ...defaults(), [K.usedFeaturedEnabled]: '1' })).toHaveLength(1);
    expect(prerequisiteProblems({ ...defaults(), [K.usedFeaturedEnabled]: '1', [K.usedFeaturedPrice]: '50', [K.usedFeaturedDays]: '0' })).toHaveLength(1);
    expect(prerequisiteProblems({ ...defaults(), [K.usedFeaturedEnabled]: '1', [K.usedFeaturedPrice]: '50', [K.usedFeaturedDays]: '7' })).toEqual([]);
  });

  it('refuses contract billing at 0 percent', () => {
    expect(prerequisiteProblems({ ...defaults(), [K.providersContractBilling]: '1', [K.providersContractCommissionPercent]: '0' })).toHaveLength(1);
    expect(prerequisiteProblems({ ...defaults(), [K.providersContractBilling]: '1', [K.providersContractCommissionPercent]: '5' })).toEqual([]);
  });

  it('refuses clearing the price of a switch that is on', () => {
    const on = { ...defaults(), [K.providersPhase]: 'SUBSCRIPTION', [K.providersSubscriptionPrices]: '{}' };
    expect(prerequisiteProblems(on, new Set([K.providersSubscriptionPrices]))).toHaveLength(1);
  });

  it('an unrelated edit is never blocked by an old problem', () => {
    const bad = { ...defaults(), [K.providersPhase]: 'SUBSCRIPTION' };
    expect(prerequisiteProblems(bad, new Set([K.marketFeaturedPrices]))).toEqual([]);
  });

  it('the tender fees need no price map: the fee is the price', () => {
    expect(prerequisiteProblems({ ...defaults(), [K.tendersEntryFee]: '100', [K.tendersCreationFee]: '50' })).toEqual([]);
  });
});

describe('opened / closed detection', () => {
  it('finds what turns on and what turns off, per phase value', () => {
    const off = defaults();
    const quota = { ...off, [K.marketPhase]: 'QUOTA' };
    expect(newlyOpened(off, quota).map((p) => p.id)).toEqual(['market.phase:QUOTA']);
    const sub = { ...off, [K.marketPhase]: 'SUBSCRIPTION' };
    expect(newlyOpened(quota, sub).map((p) => p.id)).toEqual(['market.phase:SUBSCRIPTION']);
    expect(newlyClosed(quota, off).map((p) => p.id)).toEqual(['market.phase:QUOTA']);
    expect(newlyOpened(off, { ...off, [K.tendersEntryFee]: '100' }).map((p) => p.id)).toEqual(['tenders.entryFee']);
    expect(newlyOpened(off, off)).toEqual([]);
  });
});

describe('managed-market commission switch', () => {
  it('is off at 0 (the launch default) and on for any percent above 0', () => {
    expect(isSwitchOn('market.managed.commissionPercent', { 'market.managed.commissionPercent': '0' })).toBe(false);
    expect(isSwitchOn('market.managed.commissionPercent', { 'market.managed.commissionPercent': '2.5' })).toBe(true);
  });
  it('cannot be on while payment through Montra is off', () => {
    const bad = prerequisiteProblems({ 'market.managed.commissionPercent': '3', 'market.managed.payment.enabled': '0' });
    expect(bad.map((p) => p.switchKey)).toEqual(['market.managed.commissionPercent']);
    expect(prerequisiteProblems({ 'market.managed.commissionPercent': '3', 'market.managed.payment.enabled': '1' })).toEqual([]);
    expect(prerequisiteProblems({ 'market.managed.commissionPercent': '0', 'market.managed.payment.enabled': '0' })).toEqual([]);
  });
});

describe('instant-job commission switch', () => {
  const on = (over: Record<string, string> = {}) => ({ 'services.jobCommissionEnabled': '1', 'services.jobCommissionPercent': '5', ...over });
  it('is off by default and on for a truthy switch', () => {
    expect(isSwitchOn('services.jobCommissionEnabled', {})).toBe(false);
    expect(isSwitchOn('services.jobCommissionEnabled', { 'services.jobCommissionEnabled': '0' })).toBe(false);
    expect(isSwitchOn('services.jobCommissionEnabled', { 'services.jobCommissionEnabled': 'true' })).toBe(true);
  });
  it('cannot be on while the percent is zero or missing', () => {
    expect(prerequisiteProblems(on({ 'services.jobCommissionPercent': '0' })).map((p) => p.switchKey)).toEqual(['services.jobCommissionEnabled']);
    expect(prerequisiteProblems({ 'services.jobCommissionEnabled': '1' }).map((p) => p.switchKey)).toEqual(['services.jobCommissionEnabled']);
    expect(prerequisiteProblems(on())).toEqual([]);
    expect(prerequisiteProblems({ 'services.jobCommissionEnabled': '0', 'services.jobCommissionPercent': '0' })).toEqual([]);
  });
  it('a percent edit while the switch is on is checked too', () => {
    expect(prerequisiteProblems(on({ 'services.jobCommissionPercent': '0' }), new Set(['services.jobCommissionPercent']))).toHaveLength(1);
  });
  it('is in the opening plan after the free instant dispatch', () => {
    const entry = SWITCH_PLAN.find((p) => p.id === 'services.jobCommissionEnabled');
    expect(entry).toMatchObject({ key: 'services.jobCommissionEnabled', step: 2 });
    expect(newlyOpened({}, on()).map((p) => p.id)).toEqual(['services.jobCommissionEnabled']);
  });
});

describe('instant-job payment-through-Montra switch', () => {
  it('is off for DIRECT_CASH, empty and garbage, on only for THROUGH_MONTRA (any case)', () => {
    expect(isSwitchOn('services.jobPayment', {})).toBe(false);
    expect(isSwitchOn('services.jobPayment', { 'services.jobPayment': 'DIRECT_CASH' })).toBe(false);
    expect(isSwitchOn('services.jobPayment', { 'services.jobPayment': 'nonsense' })).toBe(false);
    expect(isSwitchOn('services.jobPayment', { 'services.jobPayment': 'through_montra' })).toBe(true);
  });
  it('is the last technician step: after the commission, opened as one plan entry', () => {
    const entry = SWITCH_PLAN.find((p) => p.id === 'services.jobPayment')!;
    expect(entry).toMatchObject({ key: 'services.jobPayment', target: 'THROUGH_MONTRA', step: 3 });
    expect(entry.step).toBeGreaterThan(SWITCH_PLAN.find((p) => p.id === 'services.jobCommissionEnabled')!.step);
    expect(newlyOpened({}, { 'services.jobPayment': 'THROUGH_MONTRA' }).map((p) => p.id)).toEqual(['services.jobPayment']);
    expect(newlyClosed({ 'services.jobPayment': 'THROUGH_MONTRA' }, { 'services.jobPayment': 'DIRECT_CASH' }).map((p) => p.id)).toEqual(['services.jobPayment']);
  });
  it('the registry marks it a profit switch whose off value is DIRECT_CASH', () => {
    const def = SETTINGS_REGISTRY.find((d) => d.key === 'services.jobPayment')!;
    expect(def).toMatchObject({ profitSwitch: true, profitOffValue: 'DIRECT_CASH', defaultValue: 'DIRECT_CASH', type: 'select' });
  });
});
