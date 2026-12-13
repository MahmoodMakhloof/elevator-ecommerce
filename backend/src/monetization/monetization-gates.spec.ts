import { DEFAULT_GATE_CONFIG, GateMetrics, dateState, evaluateGates, evaluateSwitch, validateEarliestOpenDate } from './monetization-gates';
import { SWITCH_PLAN } from './profit-switch-rules';

const healthy: GateMetrics = {
  firstOfferMedianMinutes: 30, firstOfferSample: 100,
  responseRatePct: 60, dispatches: 400,
  activeTraders: 50, tradersWithDeal: 20,
  opsOverdueQueues: 0, opsOverdueKeys: [],
};
const empty: GateMetrics = {
  firstOfferMedianMinutes: null, firstOfferSample: 0,
  responseRatePct: null, dispatches: 0,
  activeTraders: 0, tradersWithDeal: 0,
  opsOverdueQueues: null, opsOverdueKeys: [],
};
const c = DEFAULT_GATE_CONFIG;

describe('gates', () => {
  it('pass on healthy numbers', () => {
    const g = evaluateGates(healthy, c);
    expect(Object.values(g).map((x) => x.status)).toEqual(['PASS', 'PASS', 'PASS', 'PASS']);
    expect(g.dealCoverage.value).toBe(40);
  });

  it('fail on the wrong side of each threshold', () => {
    expect(evaluateGates({ ...healthy, firstOfferMedianMinutes: 61 }, c).firstOffer.status).toBe('FAIL');
    expect(evaluateGates({ ...healthy, responseRatePct: 39.9 }, c).responseRate.status).toBe('FAIL');
    expect(evaluateGates({ ...healthy, tradersWithDeal: 5 }, c).dealCoverage.status).toBe('FAIL');
    expect(evaluateGates({ ...healthy, opsOverdueQueues: 1, opsOverdueKeys: ['returns'] }, c).opsSla.status).toBe('FAIL');
  });

  it('say "no data" honestly, never a pass', () => {
    const g = evaluateGates(empty, c);
    expect(Object.values(g).map((x) => x.status)).toEqual(['NO_DATA', 'NO_DATA', 'NO_DATA', 'NO_DATA']);
  });

  it('a sample below the minimum is no data even when the number looks great', () => {
    const g = evaluateGates({ ...healthy, firstOfferMedianMinutes: 1, firstOfferSample: 3, responseRatePct: 100, dispatches: 5 }, c);
    expect(g.firstOffer.status).toBe('NO_DATA');
    expect(g.responseRate.status).toBe('NO_DATA');
  });

  it('an empty ops inbox read is no data; a clean one passes', () => {
    expect(evaluateGates({ ...healthy, opsOverdueQueues: null }, c).opsSla.status).toBe('NO_DATA');
    expect(evaluateGates({ ...healthy, opsOverdueQueues: 0 }, c).opsSla.status).toBe('PASS');
  });
});

describe('the earliest open date', () => {
  const now = new Date('2027-06-01T12:00:00Z');
  it('empty (the default) is locked', () => {
    expect(dateState('', now)).toMatchObject({ set: false, reached: false });
    expect(dateState(undefined, now)).toMatchObject({ set: false, reached: false });
    expect(dateState('garbage', now)).toMatchObject({ set: false, reached: false });
  });
  it('reports days left before the date and reached on or after it', () => {
    expect(dateState('2027-07-01', now)).toMatchObject({ set: true, reached: false, daysLeft: 30 });
    expect(dateState('2027-06-01', now)).toMatchObject({ set: true, reached: true });
  });
  it('validates the format and real calendar dates', () => {
    expect(validateEarliestOpenDate('2027-09-01')).toBeNull();
    expect(validateEarliestOpenDate('2027-02-30')).not.toBeNull();
    expect(validateEarliestOpenDate('01/09/2027')).not.toBeNull();
  });
});

describe('a switch is ready only when date, gates and payability all hold', () => {
  const now = new Date('2027-06-01T12:00:00Z');
  const entry = (id: string) => SWITCH_PLAN.find((p) => p.id === id)!;
  const reached = dateState('2027-01-01', now);

  it('with healthy gates after the date', () => {
    const r = evaluateSwitch(entry('market.phase:QUOTA'), evaluateGates(healthy, c), reached, true);
    expect(r).toMatchObject({ ready: true, dateOk: true, gateStatus: 'ALL_PASS', unmetAr: [] });
  });

  it('never before the date, even with perfect gates', () => {
    const r = evaluateSwitch(entry('tenders.entryFee'), evaluateGates(healthy, c), dateState('', now), true);
    expect(r.ready).toBe(false);
    expect(r.unmetAr[0]).toContain('أقرب تاريخ');
  });

  it('a failing gate and a missing price both show up as reasons', () => {
    const r = evaluateSwitch(entry('market.phase:QUOTA'), evaluateGates({ ...healthy, responseRatePct: 5 }, c), reached, false);
    expect(r.ready).toBe(false);
    expect(r.failing).toEqual(['responseRate']);
    expect(r.unmetAr.length).toBe(2);
  });

  it('only the gates of this switch count: tender entry fee ignores deal coverage', () => {
    const r = evaluateSwitch(entry('tenders.entryFee'), evaluateGates({ ...healthy, tradersWithDeal: 0 }, c), reached, true);
    expect(r.ready).toBe(true);
    const q = evaluateSwitch(entry('market.phase:QUOTA'), evaluateGates({ ...healthy, tradersWithDeal: 0 }, c), reached, true);
    expect(q.ready).toBe(false);
  });

  it('no data blocks readiness (advisory: an admin may still confirm)', () => {
    const r = evaluateSwitch(entry('market.phase:SUBSCRIPTION'), evaluateGates(empty, c), reached, true);
    expect(r).toMatchObject({ ready: false, gateStatus: 'NO_DATA' });
  });
});
