import {
  canTransition,
  chargeKeys,
  commissionDueAt,
  commissionForMonth,
  contractMonthStart,
  dueContractMonths,
  featuredUntilAfter,
  isOverdue,
  newChargeReference,
  payerMayCancel,
  roundMoney,
} from './platform-charge-policy';

const d = (s: string) => new Date(`${s}T00:00:00Z`);

describe('charge state machine', () => {
  it('moves forward only; CONFIRMED, CANCELLED and VOID are final', () => {
    expect(canTransition('PENDING', 'RECEIPT_SUBMITTED')).toBe(true);
    expect(canTransition('RECEIPT_SUBMITTED', 'CONFIRMED')).toBe(true);
    // a rejected receipt sends it back to PENDING (the obligation stays)
    expect(canTransition('RECEIPT_SUBMITTED', 'PENDING')).toBe(true);
    for (const final of ['CONFIRMED', 'CANCELLED', 'VOID'] as const) {
      for (const to of ['PENDING', 'RECEIPT_SUBMITTED', 'CONFIRMED', 'CANCELLED', 'VOID'] as const) {
        expect(canTransition(final, to)).toBe(false);
      }
    }
  });

  it('only an unpaid featuring request can be withdrawn by the payer, never a commission bill', () => {
    expect(payerMayCancel('USED_FEATURED', 'PENDING')).toBe(true);
    expect(payerMayCancel('USED_FEATURED', 'RECEIPT_SUBMITTED')).toBe(false);
    expect(payerMayCancel('USED_FEATURED', 'CONFIRMED')).toBe(false);
    expect(payerMayCancel('CONTRACT_COMMISSION', 'PENDING')).toBe(false);
  });
});

describe('keys and references', () => {
  it('issue keys are stable per subject and period; the wallet key is one per charge', () => {
    expect(chargeKeys.contractCommission('c1', 3)).toBe('CONTRACT_COMMISSION:c1:3');
    expect(chargeKeys.contractCommission('c1', 3)).toBe(chargeKeys.contractCommission('c1', 3));
    expect(chargeKeys.contractCommission('c1', 3)).not.toBe(chargeKeys.contractCommission('c1', 4));
    expect(chargeKeys.usedFeatured('l1', 0)).not.toBe(chargeKeys.usedFeatured('l1', 1));
    expect(chargeKeys.wallet('x')).toBe('platform-charge:x');
    expect(chargeKeys.jobPayment('j1')).toBe('JOB_PAYMENT:j1');
  });

  it('references are readable and per kind', () => {
    expect(newChargeReference('USED_FEATURED')).toMatch(/^UF-[A-Z2-9]{6}$/);
    expect(newChargeReference('CONTRACT_COMMISSION')).toMatch(/^CC-[A-Z2-9]{6}$/);
    expect(newChargeReference('JOB_PAYMENT')).toMatch(/^JP-[A-Z2-9]{6}$/);
  });
});

describe('money rounding', () => {
  it('commission = monthly price × percent, rounded to the currency decimals', () => {
    expect(commissionForMonth(1000, 5)).toBe(50);
    expect(commissionForMonth(1234.56, 5, 2)).toBe(61.73);
    expect(commissionForMonth(1000, 2.5, 0)).toBe(25);
    expect(commissionForMonth(333.333, 5, 3)).toBe(16.667);
  });

  it('is zero (never negative, never NaN) for a missing price or rate and caps the rate at 100', () => {
    expect(commissionForMonth(0, 5)).toBe(0);
    expect(commissionForMonth(-10, 5)).toBe(0);
    expect(commissionForMonth(1000, 0)).toBe(0);
    expect(commissionForMonth(1000, Number.NaN)).toBe(0);
    expect(commissionForMonth(1000, 250)).toBe(1000);
    expect(roundMoney(1.005, 2)).toBe(1.01);
  });
});

describe('contract months to bill', () => {
  const base = { billing: 'IN_APP', status: 'ACTIVE', startDate: d('2027-01-15'), months: 6, acceptedAt: d('2027-01-10'), cancelledAt: null as Date | null };

  it('month 0 starts on the start date; the next ones one calendar month apart', () => {
    expect(contractMonthStart(d('2027-01-15'), 0).toISOString().slice(0, 10)).toBe('2027-01-15');
    expect(contractMonthStart(d('2027-01-15'), 1).toISOString().slice(0, 10)).toBe('2027-02-15');
    expect(contractMonthStart(d('2027-01-31'), 1).getUTCMonth()).toBe(1);
  });

  it('bills each started month, no future month', () => {
    expect(dueContractMonths(base, d('2027-01-14'))).toEqual([]);
    expect(dueContractMonths(base, d('2027-01-15'))).toEqual([0]);
    expect(dueContractMonths(base, d('2027-03-20'))).toEqual([0, 1, 2]);
    expect(dueContractMonths(base, d('2030-01-01'))).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('never bills an off-platform, unaccepted, declined or expired contract', () => {
    const now = d('2027-03-20');
    expect(dueContractMonths({ ...base, billing: 'OFF_PLATFORM' }, now)).toEqual([]);
    expect(dueContractMonths({ ...base, acceptedAt: null }, now)).toEqual([]);
    for (const status of ['PROPOSED', 'DECLINED', 'WITHDRAWN', 'EXPIRED']) {
      expect(dueContractMonths({ ...base, status }, now)).toEqual([]);
    }
  });

  it('stops at the cancellation: months that began before it stay billable, later ones are not', () => {
    const cancelled = { ...base, status: 'CANCELLED', cancelledAt: d('2027-02-20') };
    expect(dueContractMonths(cancelled, d('2027-06-01'))).toEqual([0, 1]);
  });

  it('the invoice falls due 14 days after the month starts', () => {
    expect(commissionDueAt(d('2027-01-15'), 0).toISOString().slice(0, 10)).toBe('2027-01-29');
  });

  it('is overdue only while still open and past due', () => {
    expect(isOverdue({ status: 'PENDING', dueAt: d('2027-01-01') }, d('2027-01-02'))).toBe(true);
    expect(isOverdue({ status: 'CONFIRMED', dueAt: d('2027-01-01') }, d('2027-01-02'))).toBe(false);
    expect(isOverdue({ status: 'PENDING', dueAt: null }, d('2027-01-02'))).toBe(false);
  });
});

describe('featuring period', () => {
  it('starts now when not featured, extends a running feature instead of overlapping it', () => {
    const now = d('2027-01-01');
    expect(featuredUntilAfter(null, now, 7).toISOString().slice(0, 10)).toBe('2027-01-08');
    expect(featuredUntilAfter(d('2026-12-01'), now, 7).toISOString().slice(0, 10)).toBe('2027-01-08');
    expect(featuredUntilAfter(d('2027-01-05'), now, 7).toISOString().slice(0, 10)).toBe('2027-01-12');
  });
});
