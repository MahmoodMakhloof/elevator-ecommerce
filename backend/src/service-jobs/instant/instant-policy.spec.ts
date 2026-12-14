import { Prisma } from '@prisma/client';
import {
  DEFAULT_INSTANT_SETTINGS,
  INSTANT_SETTING_KEYS as K,
  InstantCandidate,
  acceptsOffers,
  autoConfirmDue,
  cleanDuesLimits,
  computeCommission,
  computeReportTotals,
  disputeOpen,
  duesExceeded,
  nextWave,
  noShowDue,
  offerExpiresAt,
  parseInstantSettings,
  paymentMismatch,
  rankInstantCandidates,
  settleAfterAt,
  stampPaymentMode,
  throughMontraSplit,
  waveDecision,
} from './instant-policy';
import { PROVIDER_SETTING_KEYS, DEFAULT_PROVIDER_SETTINGS, parseProviderSettings } from '../../providers/provider-policy';
import { getSettingDefinition } from '../../settings/settings-registry';

const c = (providerId: string, over: Partial<InstantCandidate> = {}): InstantCandidate => ({
  providerId,
  distanceKm: 5,
  weightedRating: 4,
  responseRate: 80,
  activeJobs: 0,
  ...over,
});
const ids = (l: InstantCandidate[]) => l.map((x) => x.providerId);
const opts = { radiusKm: 0, maxActivePerProvider: 1 };

describe('instant settings', () => {
  it('defaults keep the old behaviour (OFFERS) and equal the registry defaults', () => {
    expect(parseInstantSettings({})).toEqual(DEFAULT_INSTANT_SETTINGS);
    expect(DEFAULT_INSTANT_SETTINGS.dispatchMode).toBe('OFFERS');
    expect(parseProviderSettings({}).instant).toEqual(DEFAULT_PROVIDER_SETTINGS.instant);
    for (const [name, key] of Object.entries(K)) {
      const def = getSettingDefinition(key);
      expect(def).toBeDefined();
      const v = (DEFAULT_INSTANT_SETTINGS as unknown as Record<string, unknown>)[name];
      const expected = typeof v === 'boolean' ? (v ? '1' : '0') : typeof v === 'object' ? JSON.stringify(v) : String(v);
      expect(def!.defaultValue).toBe(expected);
    }
    expect(Object.values(PROVIDER_SETTING_KEYS)).toContain('services.dispatchMode');
  });

  it('reads stored values and ignores garbage / out-of-range ones', () => {
    const s = parseInstantSettings({
      [K.dispatchMode]: 'instant',
      [K.waveSize]: '5',
      [K.acceptWindowSeconds]: '10', // below 30 → default
      [K.maxWaves]: 'x',
      [K.fallbackToOffers]: '0',
      [K.radiusKm]: '25',
      [K.visitFeePolicy]: 'WAIVED_IF_REPAIRED',
      [K.noShowMinutes]: '5000',
    });
    expect(s).toMatchObject({ dispatchMode: 'INSTANT', waveSize: 5, acceptWindowSeconds: 120, maxWaves: 5, fallbackToOffers: false, radiusKm: 25, visitFeePolicy: 'WAIVED_IF_REPAIRED', noShowMinutes: 120 });
    expect(parseInstantSettings({ [K.dispatchMode]: 'weird' }).dispatchMode).toBe('OFFERS');
  });
});

describe('acceptsOffers', () => {
  it('true for every OFFERS job and for an INSTANT job only after it fell back', () => {
    expect(acceptsOffers({ mode: 'OFFERS' })).toBe(true);
    expect(acceptsOffers({ mode: undefined })).toBe(true);
    expect(acceptsOffers({ mode: 'INSTANT' }, { state: 'DISPATCHING' })).toBe(false);
    expect(acceptsOffers({ mode: 'INSTANT' }, { state: 'ACCEPTED' })).toBe(false);
    expect(acceptsOffers({ mode: 'INSTANT' }, null)).toBe(false);
    expect(acceptsOffers({ mode: 'INSTANT' }, { state: 'FELL_BACK' })).toBe(true);
  });
});

describe('rankInstantCandidates', () => {
  it('orders by distance, then rating, response rate, fewest active jobs, id', () => {
    const list = [
      c('d', { distanceKm: 9 }),
      c('b', { distanceKm: 2, weightedRating: 4.2 }),
      c('a', { distanceKm: 2, weightedRating: 4.6 }),
      c('f', { distanceKm: 2, weightedRating: 4.2, responseRate: 95 }),
      c('g', { distanceKm: 2, weightedRating: 4.2, responseRate: 80, activeJobs: 0 }),
      c('e', { distanceKm: 2, weightedRating: 4.2, responseRate: 80 }),
    ];
    expect(ids(rankInstantCandidates(list, { ...opts, maxActivePerProvider: 3 }))).toEqual(['a', 'f', 'b', 'e', 'g', 'd']);
  });

  it('prefers the technician with fewer active jobs on a tie', () => {
    const r = rankInstantCandidates([c('x', { activeJobs: 1 }), c('y', { activeJobs: 0 })], { ...opts, maxActivePerProvider: 3 });
    expect(ids(r)).toEqual(['y', 'x']);
  });

  it('unknown distance ranks after every known one, even a far one', () => {
    const r = rankInstantCandidates([c('u', { distanceKm: null, weightedRating: 5 }), c('far', { distanceKm: 300 }), c('near', { distanceKm: 1 })], opts);
    expect(ids(r)).toEqual(['near', 'far', 'u']);
  });

  it('a radius drops known-farther providers but keeps unknown ones', () => {
    const r = rankInstantCandidates([c('in', { distanceKm: 10 }), c('out', { distanceKm: 30 }), c('u', { distanceKm: null })], { ...opts, radiusKm: 20 });
    expect(ids(r)).toEqual(['in', 'u']);
  });

  it('excludes already-offered / declined providers and those at their active limit', () => {
    const r = rankInstantCandidates([c('a'), c('b', { activeJobs: 1 }), c('c'), c('d', { activeJobs: 2 })], { ...opts, maxActivePerProvider: 2, exclude: new Set(['c']) });
    expect(ids(r)).toEqual(['a', 'b']);
    expect(ids(rankInstantCandidates([c('b', { activeJobs: 1 })], opts))).toEqual([]);
  });

  it('is deterministic for identical candidates (id order) and does not mutate the input', () => {
    const input = [c('z'), c('m'), c('a')];
    const copy = [...input];
    expect(ids(rankInstantCandidates(input, opts))).toEqual(['a', 'm', 'z']);
    expect(input).toEqual(copy);
  });
});

describe('waves', () => {
  it('nextWave takes the first waveSize (at least one)', () => {
    expect(nextWave(['a', 'b', 'c', 'd'], 3)).toEqual(['a', 'b', 'c']);
    expect(nextWave(['a'], 3)).toEqual(['a']);
    expect(nextWave(['a', 'b'], 0)).toEqual(['a']);
  });

  it('sends while waves and candidates remain, then falls back (or expires with fallback off)', () => {
    expect(waveDecision({ wavesSent: 0, remaining: 4, maxWaves: 5, fallbackToOffers: true })).toBe('SEND');
    expect(waveDecision({ wavesSent: 4, remaining: 1, maxWaves: 5, fallbackToOffers: true })).toBe('SEND');
    expect(waveDecision({ wavesSent: 5, remaining: 9, maxWaves: 5, fallbackToOffers: true })).toBe('FALL_BACK');
    expect(waveDecision({ wavesSent: 2, remaining: 0, maxWaves: 5, fallbackToOffers: true })).toBe('FALL_BACK');
    expect(waveDecision({ wavesSent: 5, remaining: 9, maxWaves: 5, fallbackToOffers: false })).toBe('EXPIRE');
    expect(waveDecision({ wavesSent: 0, remaining: 0, maxWaves: 5, fallbackToOffers: false })).toBe('EXPIRE');
  });

  it('an offer lapses acceptWindowSeconds after the wave went out', () => {
    const now = new Date('2026-12-15T10:00:00Z');
    expect(offerExpiresAt(now, 120).toISOString()).toBe('2026-12-15T10:02:00.000Z');
  });
});

describe('timers', () => {
  const t0 = new Date('2026-12-15T10:00:00Z');
  it('auto-confirm is due exactly after the configured hours', () => {
    expect(autoConfirmDue(t0, new Date(t0.getTime() + 72 * 3_600_000 - 1), 72)).toBe(false);
    expect(autoConfirmDue(t0, new Date(t0.getTime() + 72 * 3_600_000), 72)).toBe(true);
  });
  it('no-show is due exactly after the configured minutes', () => {
    expect(noShowDue(t0, new Date(t0.getTime() + 119 * 60_000), 120)).toBe(false);
    expect(noShowDue(t0, new Date(t0.getTime() + 120 * 60_000), 120)).toBe(true);
  });
});

describe('report totals (Decimal)', () => {
  it('sums parts exactly and adds labour and visit fee (no float drift)', () => {
    const r = computeReportTotals(
      { parts: [{ name: 'كونتاكتور', qty: 3, unitPrice: 0.1 }, { name: 'سوستة', qty: 2, unitPrice: '12.345' }], labour: 100.2, visitFee: 50 },
      { decimals: 2, visitFeePolicy: 'CUSTOMER' },
    );
    expect(r.partsTotal.toFixed(2)).toBe('25.00'); // 0.30 + 24.69 (12.35 × 2: unit rounded first)
    expect(r.total.toFixed(2)).toBe('175.20');
    expect(r.parts[1]).toMatchObject({ unitPrice: '12.35', lineTotal: '24.70' });
  });

  it('rounds to the currency decimals (0 for IQD, 3 for KWD)', () => {
    expect(computeReportTotals({ labour: 10.6, visitFee: 0.4 }, { decimals: 0, visitFeePolicy: 'CUSTOMER' }).total.toString()).toBe('11');
    expect(computeReportTotals({ labour: 1.2345 }, { decimals: 3, visitFeePolicy: 'CUSTOMER' }).labour.toString()).toBe('1.235');
  });

  it('WAIVED_IF_REPAIRED drops the visit fee only when work or parts were charged', () => {
    const worked = computeReportTotals({ labour: 80, visitFee: 30 }, { decimals: 2, visitFeePolicy: 'WAIVED_IF_REPAIRED' });
    expect(worked.visitFee.toString()).toBe('0');
    expect(worked.total.toString()).toBe('80');
    expect(worked.visitFeeWaived).toBe(true);
    const noWork = computeReportTotals({ visitFee: 30 }, { decimals: 2, visitFeePolicy: 'WAIVED_IF_REPAIRED' });
    expect(noWork.total.toString()).toBe('30');
    expect(noWork.visitFeeWaived).toBe(false);
    expect(computeReportTotals({ labour: 80, visitFee: 30 }, { decimals: 2, visitFeePolicy: 'CUSTOMER' }).total.toString()).toBe('110');
  });

  it('a payment mismatch is any difference of at least one minor unit', () => {
    expect(paymentMismatch(new Prisma.Decimal('350.00'), 350, 2)).toBe(false);
    expect(paymentMismatch('350.00', '349.99', 2)).toBe(true);
    expect(paymentMismatch('350.004', '350', 2)).toBe(false);
  });
});

describe('commission maths (Decimal, base per setting)', () => {
  const D = (v: string | number) => new Prisma.Decimal(v);
  const calc = (confirmed: string, parts: string, percent: string, base: 'LABOUR_AND_VISIT' | 'TOTAL', decimals = 2) =>
    computeCommission({ confirmed, partsTotal: parts, percent, base }, decimals);

  it('LABOUR_AND_VISIT excludes parts: 10 % of (401 − 151) = 25', () => {
    const r = calc('401', '151', '10', 'LABOUR_AND_VISIT');
    expect(r.base.toString()).toBe('250');
    expect(r.amount.toString()).toBe('25');
    expect(r.net.toString()).toBe('376');
  });
  it('TOTAL takes the whole confirmed amount', () => {
    const r = calc('401', '151', '10', 'TOTAL');
    expect(r.base.toString()).toBe('401');
    expect(r.amount.toString()).toBe('40.1');
    expect(r.net.toString()).toBe('360.9');
  });
  it('parts above the confirmed amount floor the base at 0 (never a negative commission)', () => {
    const r = calc('100', '150', '10', 'LABOUR_AND_VISIT');
    expect(r.base.toString()).toBe('0');
    expect(r.amount.toString()).toBe('0');
    expect(r.net.toString()).toBe('100');
  });
  it('0 % writes a zero commission (the settlement row still exists for statistics)', () => {
    const r = calc('350', '0', '0', 'LABOUR_AND_VISIT');
    expect(r.amount.toString()).toBe('0');
    expect(r.net.toString()).toBe('350');
  });
  it('rounds half up to the currency decimals: 0 (JPY-like), 2 (EGP), 3 (KWD-like)', () => {
    expect(calc('105', '0', '2.5', 'TOTAL', 0).amount.toString()).toBe('3'); // 2.625 → 3
    expect(calc('100.50', '0', '2.5', 'TOTAL', 2).amount.toString()).toBe('2.51'); // 2.5125 → 2.51
    expect(calc('100.505', '0', '2.5', 'TOTAL', 3).amount.toString()).toBe('2.513'); // 2.5126… → 2.513
    expect(calc('0.005', '0', '50', 'TOTAL', 2).base.toString()).toBe('0.01'); // the base itself is rounded to the decimals
  });
  it('is exact where floats are not: 0.1 + 0.2 style sums never drift', () => {
    const r = calc('0.30', '0', '33.33', 'TOTAL', 2);
    expect(r.amount.toString()).toBe('0.1');
    expect(r.net.plus(r.amount).equals(D('0.30'))).toBe(true);
  });
  it('commission + net always equal the confirmed amount', () => {
    for (const [c, p, pct, b, d] of [['999.99', '120.5', '7.5', 'LABOUR_AND_VISIT', 2], ['12345.678', '0', '3.33', 'TOTAL', 3], ['77', '80', '12', 'LABOUR_AND_VISIT', 0]] as const) {
      const r = calc(c, p, pct, b, d);
      expect(r.amount.plus(r.net).equals(D(c).toDecimalPlaces(d, Prisma.Decimal.ROUND_HALF_UP))).toBe(true);
    }
  });
  it('a percent above 100 is capped at 100', () => {
    expect(calc('200', '0', '150', 'TOTAL').amount.toString()).toBe('200');
  });
});

describe('settlement timing and the dispute window', () => {
  const paid = new Date('2026-12-01T10:00:00Z');
  it('settleAfter = paidAt + window hours (0 = at once)', () => {
    expect(settleAfterAt(paid, 48).toISOString()).toBe('2026-12-03T10:00:00.000Z');
    expect(settleAfterAt(paid, 0).getTime()).toBe(paid.getTime());
    expect(settleAfterAt(paid, -5).getTime()).toBe(paid.getTime());
  });
  it('a dispute is possible strictly before settleAfter', () => {
    const after = settleAfterAt(paid, 48);
    expect(disputeOpen(after, new Date('2026-12-03T09:59:59Z'))).toBe(true);
    expect(disputeOpen(after, after)).toBe(false);
    expect(disputeOpen(settleAfterAt(paid, 0), paid)).toBe(false);
    expect(disputeOpen(null, paid)).toBe(false);
  });
});

describe('commission settings and the dues limit', () => {
  it('parse: switch off by default, percent / base / window / limits validated, garbage → defaults', () => {
    expect(DEFAULT_INSTANT_SETTINGS).toMatchObject({ jobCommissionEnabled: false, jobCommissionPercent: 0, jobCommissionBase: 'LABOUR_AND_VISIT', disputeWindowHours: 48, providerDuesLimit: {} });
    const s = parseInstantSettings({
      [K.jobCommissionEnabled]: '1',
      [K.jobCommissionPercent]: '7.456',
      [K.jobCommissionBase]: 'total',
      [K.disputeWindowHours]: '72',
      [K.providerDuesLimit]: '{"eg": 500, "SA": "300", "XYZ": 5, "AE": -1, "KW": 0}',
    });
    expect(s).toMatchObject({ jobCommissionEnabled: true, jobCommissionPercent: 7.46, jobCommissionBase: 'TOTAL', disputeWindowHours: 72, providerDuesLimit: { EG: 500, SA: 300 } });
    expect(parseInstantSettings({ [K.jobCommissionPercent]: '150' }).jobCommissionPercent).toBe(0);
    expect(parseInstantSettings({ [K.jobCommissionPercent]: 'abc' }).jobCommissionPercent).toBe(0);
    expect(parseInstantSettings({ [K.disputeWindowHours]: '9999' }).disputeWindowHours).toBe(48);
    expect(parseInstantSettings({ [K.jobCommissionBase]: 'nope' }).jobCommissionBase).toBe('LABOUR_AND_VISIT');
    expect(parseInstantSettings({ [K.providerDuesLimit]: 'not json' }).providerDuesLimit).toEqual({});
    expect(parseInstantSettings({ [K.providerDuesLimit]: '[1,2]' }).providerDuesLimit).toEqual({});
    expect(cleanDuesLimits({ eg: '250.5' })).toEqual({ EG: 250.5 });
  });
  it('dues above the limit exclude a technician from waves; at the limit or without a limit he stays', () => {
    expect(duesExceeded('500.01', 500)).toBe(true);
    expect(duesExceeded('500', 500)).toBe(false);
    expect(duesExceeded('9999', null)).toBe(false);
    expect(duesExceeded('9999', 0)).toBe(false);
    const list = [c('a', { openDues: 600 }), c('b', { openDues: 500 }), c('c'), c('d', { openDues: 10_000 })];
    expect(ids(rankInstantCandidates(list, { ...opts, duesLimit: 500 }))).toEqual(['b', 'c']);
    // No limit configured for the country: nobody is excluded.
    expect(ids(rankInstantCandidates(list, { ...opts, duesLimit: null }))).toEqual(['a', 'b', 'c', 'd']);
  });
});

describe('payment mode stamping (THROUGH_MONTRA is EGP only)', () => {
  it('stamps THROUGH_MONTRA only for an EGP job; every other currency is direct cash', () => {
    expect(stampPaymentMode('THROUGH_MONTRA', 'EGP')).toBe('THROUGH_MONTRA');
    expect(stampPaymentMode('THROUGH_MONTRA', 'egp')).toBe('THROUGH_MONTRA');
    expect(stampPaymentMode('THROUGH_MONTRA', 'SAR')).toBe('DIRECT_CASH');
    expect(stampPaymentMode('THROUGH_MONTRA', 'USD')).toBe('DIRECT_CASH');
    expect(stampPaymentMode('DIRECT_CASH', 'EGP')).toBe('DIRECT_CASH');
  });
  it('the setting parses to DIRECT_CASH unless it says THROUGH_MONTRA', () => {
    expect(DEFAULT_INSTANT_SETTINGS.jobPayment).toBe('DIRECT_CASH');
    expect(parseInstantSettings({}).jobPayment).toBe('DIRECT_CASH');
    expect(parseInstantSettings({ [K.jobPayment]: 'through_montra' }).jobPayment).toBe('THROUGH_MONTRA');
    expect(parseInstantSettings({ [K.jobPayment]: 'garbage' }).jobPayment).toBe('DIRECT_CASH');
    expect(getSettingDefinition(K.jobPayment)?.defaultValue).toBe('DIRECT_CASH');
  });
});

describe('through-Montra split (conservation: paid = net + commission + refund)', () => {
  const D = (v: Prisma.Decimal.Value) => new Prisma.Decimal(v);
  const check = (r: ReturnType<typeof throughMontraSplit>) => expect(r.commission.net.plus(r.commission.amount).plus(r.refund).toFixed(3)).toBe(r.paid.toFixed(3));

  it('confirmed in full: no refund, commission on labour + visit (parts out), net = gross − commission', () => {
    const r = throughMontraSplit({ paid: 401, partsTotal: 151, percent: 10, base: 'LABOUR_AND_VISIT' }, 2);
    expect(r.gross.toString()).toBe('401');
    expect(r.commission.base.toString()).toBe('250');
    expect(r.commission.amount.toString()).toBe('25');
    expect(r.commission.net.toString()).toBe('376');
    expect(r.refund.toString()).toBe('0');
    check(r);
  });
  it('adjusted down: the difference is the refund and the commission is on the adjusted amount', () => {
    const r = throughMontraSplit({ paid: 401, gross: 300, partsTotal: 151, percent: 10, base: 'LABOUR_AND_VISIT' }, 2);
    expect(r.refund.toString()).toBe('101');
    expect(r.commission.base.toString()).toBe('149');
    expect(r.commission.amount.toString()).toBe('14.9');
    expect(r.commission.net.toString()).toBe('285.1');
    check(r);
  });
  it('a zero commission pays the whole amount out; TOTAL base takes the whole confirmed amount', () => {
    const zero = throughMontraSplit({ paid: 120.5, partsTotal: 20, percent: 0, base: 'LABOUR_AND_VISIT' }, 2);
    expect(zero.commission.amount.toString()).toBe('0');
    expect(zero.commission.net.toString()).toBe('120.5');
    const total = throughMontraSplit({ paid: 333.33, partsTotal: 100, percent: 3.5, base: 'TOTAL' }, 2);
    expect(total.commission.amount.toString()).toBe('11.67'); // 11.66655 rounded half up
    check(total);
  });
  it('parts above the amount floor the base at zero; 3-decimal currencies keep three places', () => {
    const r = throughMontraSplit({ paid: 50, gross: 40, partsTotal: 90, percent: 10, base: 'LABOUR_AND_VISIT' }, 2);
    expect(r.commission.amount.toString()).toBe('0');
    expect(r.refund.toString()).toBe('10');
    const kwd = throughMontraSplit({ paid: D('12.345'), partsTotal: 0, percent: 7, base: 'TOTAL' }, 3);
    expect(kwd.commission.amount.toString()).toBe('0.864');
    check(kwd);
  });
  it('refuses a job worth more than Montra received, or a negative one', () => {
    expect(() => throughMontraSplit({ paid: 100, gross: 100.01, partsTotal: 0, percent: 5, base: 'TOTAL' }, 2)).toThrow(RangeError);
    expect(() => throughMontraSplit({ paid: 100, gross: -1, partsTotal: 0, percent: 5, base: 'TOTAL' }, 2)).toThrow(RangeError);
  });
});
