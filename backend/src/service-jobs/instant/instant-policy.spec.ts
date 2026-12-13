import { Prisma } from '@prisma/client';
import {
  DEFAULT_INSTANT_SETTINGS,
  INSTANT_SETTING_KEYS as K,
  InstantCandidate,
  acceptsOffers,
  autoConfirmDue,
  computeReportTotals,
  nextWave,
  noShowDue,
  offerExpiresAt,
  parseInstantSettings,
  paymentMismatch,
  rankInstantCandidates,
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
      const expected = typeof v === 'boolean' ? (v ? '1' : '0') : String(v);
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
