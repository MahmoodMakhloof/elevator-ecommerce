import {
  CONTRACT_LIMITS,
  DAY_MS,
  addMonthsUTC,
  billingFor,
  buildVisitSchedule,
  canLogVisit,
  canProposeRenewal,
  cancelDecision,
  cleanIssues,
  contractEndDate,
  contractTermsProblem,
  contractTransition,
  contractValue,
  partRequestDraft,
  proposalExpired,
  readIssues,
  renewalDue,
  visitSummary,
  visitTransition,
} from './contract-policy';

const NOW = new Date('2026-12-15T10:00:00Z');
const d = (s: string) => new Date(`${s}T00:00:00Z`);

describe('maintenance contract policy', () => {
  it('adds months in UTC and clamps the day', () => {
    expect(addMonthsUTC(d('2027-01-31'), 1).toISOString().slice(0, 10)).toBe('2027-02-28');
    expect(addMonthsUTC(d('2028-01-31'), 1).toISOString().slice(0, 10)).toBe('2028-02-29');
    expect(addMonthsUTC(d('2026-12-10'), 3).toISOString().slice(0, 10)).toBe('2027-03-10');
    expect(contractEndDate(new Date('2027-01-01T15:30:00Z'), 12).toISOString()).toBe('2028-01-01T00:00:00.000Z');
  });

  it('builds visitsPerMonth × months visits spread inside each month', () => {
    const s = buildVisitSchedule(d('2027-01-01'), 3, 2);
    expect(s).toHaveLength(6);
    expect(s.map((v) => v.seq)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(s.map((v) => v.dueDate.toISOString().slice(0, 10))).toEqual(['2027-01-01', '2027-01-16', '2027-02-01', '2027-02-15', '2027-03-01', '2027-03-16']);
    const monthly = buildVisitSchedule(d('2027-01-20'), 12, 1);
    expect(monthly).toHaveLength(12);
    expect(monthly[11].dueDate.toISOString().slice(0, 10)).toBe('2027-12-20');
    // Every due date is before the end.
    const end = contractEndDate(d('2027-01-20'), 12);
    expect(monthly.every((v) => v.dueDate < end)).toBe(true);
  });

  it('validates the proposed terms', () => {
    const ok = { elevatorsCount: 2, monthlyPrice: 1500, visitsPerMonth: 1, months: 12, startDate: d('2027-01-01') };
    expect(contractTermsProblem(ok, NOW)).toBeNull();
    expect(contractTermsProblem({ ...ok, elevatorsCount: 0 }, NOW)).toBe('ELEVATORS');
    expect(contractTermsProblem({ ...ok, monthlyPrice: -1 }, NOW)).toBe('PRICE');
    expect(contractTermsProblem({ ...ok, visitsPerMonth: 9 }, NOW)).toBe('VISITS');
    expect(contractTermsProblem({ ...ok, months: 37 }, NOW)).toBe('MONTHS');
    expect(contractTermsProblem({ ...ok, months: 1.5 }, NOW)).toBe('MONTHS');
    expect(contractTermsProblem({ ...ok, startDate: d('2027-12-01') }, NOW)).toBe('START_DATE');
    expect(contractTermsProblem({ ...ok, startDate: d('2026-11-20') }, NOW)).toBeNull(); // already running (≤ 31 days back)
    expect(contractTermsProblem({ ...ok, startDate: d('2026-10-01') }, NOW)).toBe('START_DATE');
    expect(contractTermsProblem({ ...ok, startDate: new Date('nope') }, NOW)).toBe('START_DATE');
  });

  it('only the right side moves the contract', () => {
    expect(contractTransition('PROPOSED', 'ACCEPT', 'CUSTOMER')).toBe('ACTIVE');
    expect(contractTransition('PROPOSED', 'ACCEPT', 'PROVIDER')).toBeNull();
    expect(contractTransition('PROPOSED', 'WITHDRAW', 'PROVIDER')).toBe('WITHDRAWN');
    expect(contractTransition('PROPOSED', 'DECLINE', 'CUSTOMER')).toBe('DECLINED');
    expect(contractTransition('ACTIVE', 'CANCEL', 'PROVIDER')).toBe('CANCELLED');
    expect(contractTransition('ACTIVE', 'CANCEL', 'ADMIN')).toBe('CANCELLED');
    expect(contractTransition('PROPOSED', 'CANCEL', 'CUSTOMER')).toBeNull();
    expect(contractTransition('ACTIVE', 'COMPLETE', 'SYSTEM')).toBe('COMPLETED');
    expect(contractTransition('COMPLETED', 'CANCEL', 'CUSTOMER')).toBeNull();
  });

  it('cancel needs an ACTIVE contract and a reason', () => {
    expect(cancelDecision({ status: 'ACTIVE', actor: 'CUSTOMER', reason: 'انتقلت' })).toBe('OK');
    expect(cancelDecision({ status: 'ACTIVE', actor: 'CUSTOMER', reason: ' ' })).toBe('REASON');
    expect(cancelDecision({ status: 'PROPOSED', actor: 'PROVIDER', reason: 'whatever' })).toBe('STATE');
  });

  it('visit moves: log, confirm/dispute, auto-confirm, miss', () => {
    expect(visitTransition('SCHEDULED', 'LOG')).toBe('LOGGED');
    expect(visitTransition('MISSED', 'LOG')).toBe('LOGGED');
    expect(visitTransition('DISPUTED', 'LOG')).toBe('LOGGED');
    expect(visitTransition('CONFIRMED', 'LOG')).toBeNull();
    expect(visitTransition('LOGGED', 'CONFIRM')).toBe('CONFIRMED');
    expect(visitTransition('LOGGED', 'DISPUTE')).toBe('DISPUTED');
    expect(visitTransition('SCHEDULED', 'CONFIRM')).toBeNull();
    expect(visitTransition('LOGGED', 'AUTO_CONFIRM')).toBe('CONFIRMED');
    expect(visitTransition('SCHEDULED', 'MISS')).toBe('MISSED');
    expect(visitTransition('LOGGED', 'CANCEL')).toBeNull();
  });

  it('logging: not far ahead of the due date, never a future visit date', () => {
    const v = { status: 'SCHEDULED' as const, dueDate: new Date(NOW.getTime() + 5 * DAY_MS) };
    expect(canLogVisit(v, NOW, NOW)).toBe('OK');
    expect(canLogVisit({ ...v, dueDate: new Date(NOW.getTime() + 40 * DAY_MS) }, NOW, NOW)).toBe('TOO_EARLY');
    expect(canLogVisit(v, new Date(NOW.getTime() + 2 * DAY_MS), NOW)).toBe('FUTURE_DATE');
    expect(canLogVisit({ ...v, status: 'CONFIRMED' }, NOW, NOW)).toBe('STATE');
  });

  it("logs today's visit from the first hour of the day, whatever the server's clock says", () => {
    const v = { status: 'SCHEDULED' as const, dueDate: new Date('2026-12-24T00:00:00Z') };
    const noon = (day: string) => new Date(`${day}T12:00:00Z`);
    // 9 am in Cairo; the clients send noon UTC of the chosen date.
    expect(canLogVisit(v, noon('2026-12-24'), new Date('2026-12-24T07:00:00Z'))).toBe('OK');
    // Half past midnight in Cairo is still yesterday in UTC.
    expect(canLogVisit(v, noon('2026-12-24'), new Date('2026-12-23T22:30:00Z'))).toBe('OK');
    expect(canLogVisit(v, noon('2026-12-25'), new Date('2026-12-24T07:00:00Z'))).toBe('FUTURE_DATE');
  });

  it('cleans issues and prepares a part-request draft', () => {
    const issues = cleanIssues([{ title: '  حبل الجر متآكل ', description: 'يحتاج تغيير', needsPart: true }, { title: 'x' }, null, { title: 'باب الكابينة', needsPart: 'yes' }]);
    expect(issues).toEqual([
      { title: 'حبل الجر متآكل', description: 'يحتاج تغيير', needsPart: true, partRequestId: null },
      { title: 'باب الكابينة', description: null, needsPart: false, partRequestId: null },
    ]);
    expect(cleanIssues(Array.from({ length: 20 }, () => ({ title: 'abc' })))).toHaveLength(CONTRACT_LIMITS.issuesMax);
    expect(readIssues('junk')).toEqual([]);
    const draft = partRequestDraft(issues[0], { countryCode: 'EG', regionId: 'r1', city: null, reference: 'SC-ABC123', brand: 'Schindler' });
    expect(draft).toEqual({ title: 'حبل الجر متآكل', description: 'يحتاج تغيير\n(SC-ABC123)', countryCode: 'EG', regionId: 'r1', brand: 'Schindler' });
  });

  it('renewal window, proposal expiry, summary, value, billing flag', () => {
    const end = new Date(NOW.getTime() + 20 * DAY_MS);
    expect(renewalDue({ status: 'ACTIVE', endDate: end, renewalNoticeAt: null }, NOW)).toBe(true);
    expect(renewalDue({ status: 'ACTIVE', endDate: end, renewalNoticeAt: NOW }, NOW)).toBe(false);
    expect(renewalDue({ status: 'ACTIVE', endDate: new Date(NOW.getTime() + 60 * DAY_MS), renewalNoticeAt: null }, NOW)).toBe(false);
    expect(canProposeRenewal({ status: 'ACTIVE', endDate: end }, NOW)).toBe(true);
    expect(canProposeRenewal({ status: 'COMPLETED', endDate: new Date(NOW.getTime() - 40 * DAY_MS) }, NOW)).toBe(false);
    expect(canProposeRenewal({ status: 'CANCELLED', endDate: end }, NOW)).toBe(false);
    expect(proposalExpired({ status: 'PROPOSED', createdAt: new Date(NOW.getTime() - 15 * DAY_MS) }, NOW)).toBe(true);
    expect(proposalExpired({ status: 'ACTIVE', createdAt: new Date(NOW.getTime() - 15 * DAY_MS) }, NOW)).toBe(false);
    const s = visitSummary(
      [
        { status: 'CONFIRMED', dueDate: d('2026-11-01') },
        { status: 'SCHEDULED', dueDate: d('2026-12-01') },
        { status: 'SCHEDULED', dueDate: d('2027-01-01') },
        { status: 'LOGGED', dueDate: d('2026-12-10') },
      ],
      NOW,
    );
    expect(s).toMatchObject({ total: 4, confirmed: 1, scheduled: 2, overdue: 1, logged: 1 });
    expect(s.nextDue?.toISOString().slice(0, 10)).toBe('2027-01-01');
    expect(contractValue(1234.567, 12, 2)).toBe(14814.8);
    expect(billingFor(false)).toBe('OFF_PLATFORM');
    expect(billingFor(true)).toBe('IN_APP');
  });
});
