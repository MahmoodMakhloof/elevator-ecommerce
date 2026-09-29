import {
  addMonthsClamped,
  cairoToday,
  chargeForPeriod,
  contractEndDate,
  instalments,
  monthlyPrice,
  periodBounds,
  planGeneration,
  shouldExpire,
  shouldSendRenewalReminder,
  visitDatesForPeriod,
} from './maintenance-schedule';

const d = (s: string) => new Date(`${s}T00:00:00.000Z`);
const iso = (x: Date) => x.toISOString().slice(0, 10);

describe('maintenance-schedule', () => {
  describe('cairoToday', () => {
    it('uses the Cairo calendar date, not UTC', () => {
      // 23:30 UTC on Jan 31 is already Feb 1 in Cairo (UTC+2).
      expect(iso(cairoToday(new Date('2026-01-31T23:30:00Z')))).toBe('2026-02-01');
      expect(iso(cairoToday(new Date('2026-01-31T12:00:00Z')))).toBe('2026-01-31');
    });
  });

  describe('month arithmetic', () => {
    it('clamps to the end of February and never drifts after it', () => {
      const start = d('2026-01-31');
      expect(iso(addMonthsClamped(start, 1))).toBe('2026-02-28');
      expect(iso(addMonthsClamped(start, 2))).toBe('2026-03-31');
      expect(iso(addMonthsClamped(d('2028-01-31'), 1))).toBe('2028-02-29'); // leap year
    });

    it('rolls over the year', () => {
      expect(iso(addMonthsClamped(d('2026-11-15'), 3))).toBe('2027-02-15');
      expect(iso(addMonthsClamped(d('2026-12-01'), 12))).toBe('2027-12-01');
    });

    it('gives contiguous periods with inclusive ends', () => {
      const start = d('2026-01-31');
      expect(periodBounds(start, 1)).toEqual({ periodStart: d('2026-01-31'), periodEnd: d('2026-02-27') });
      expect(periodBounds(start, 2)).toEqual({ periodStart: d('2026-02-28'), periodEnd: d('2026-03-30') });
      expect(periodBounds(start, 3).periodStart).toEqual(d('2026-03-31'));
    });

    it('ends a 12-month contract the day before its anniversary', () => {
      expect(iso(contractEndDate(d('2026-03-15'), 12))).toBe('2027-03-14');
      expect(iso(contractEndDate(d('2026-01-31'), 1))).toBe('2026-02-27');
    });
  });

  describe('money', () => {
    it('splits the total evenly and lets the last month absorb the rounding', () => {
      const parts = instalments(1000, 3).map((p) => p.toFixed(2));
      expect(parts).toEqual(['333.33', '333.33', '333.34']);
      expect(monthlyPrice(12000, 12).toFixed(2)).toBe('1000.00');
      expect(instalments(500, 1).map((p) => p.toFixed(2))).toEqual(['500.00']);
    });

    it('rejects a non-positive month count', () => {
      expect(() => instalments(100, 0)).toThrow();
    });

    it('credits the deposit month by month', () => {
      // 12,000 over 12 months, 2,500 paid upfront: months 1-2 covered, month 3 half.
      const m1 = chargeForPeriod(12000, 2500, 12, 1);
      const m3 = chargeForPeriod(12000, 2500, 12, 3);
      const m4 = chargeForPeriod(12000, 2500, 12, 4);
      expect([m1.amount, m1.creditApplied, m1.amountDue].map((x) => x.toFixed(2))).toEqual(['1000.00', '1000.00', '0.00']);
      expect([m3.creditApplied, m3.amountDue].map((x) => x.toFixed(2))).toEqual(['500.00', '500.00']);
      expect([m4.creditApplied, m4.amountDue].map((x) => x.toFixed(2))).toEqual(['0.00', '1000.00']);
    });

    it('treats a deposit covering the whole contract as prepaid', () => {
      for (let k = 1; k <= 6; k++) expect(chargeForPeriod(6000, 6000, 6, k).amountDue.toFixed(2)).toBe('0.00');
    });

    it('bills every month in full with no upfront payment', () => {
      expect(chargeForPeriod(6000, 0, 6, 1).amountDue.toFixed(2)).toBe('1000.00');
    });

    it('refuses a period outside the contract', () => {
      expect(() => chargeForPeriod(100, 0, 3, 4)).toThrow();
    });
  });

  describe('visits', () => {
    it('places one visit mid-period and spreads several evenly', () => {
      const { periodStart, periodEnd } = periodBounds(d('2026-04-01'), 1); // 30 days
      expect(visitDatesForPeriod(periodStart, periodEnd, 1).map(iso)).toEqual(['2026-04-16']);
      expect(visitDatesForPeriod(periodStart, periodEnd, 2).map(iso)).toEqual(['2026-04-08', '2026-04-23']);
    });
  });

  describe('planGeneration', () => {
    const base = { startDate: d('2026-01-31'), contractMonths: 3 };

    it('generates the next period seven days ahead, not earlier', () => {
      // Period 2 starts 2026-02-28 → generated from 2026-02-21.
      expect(planGeneration({ ...base, nextPeriodIndex: 2, status: 'ACTIVE', today: d('2026-02-20') }).generate).toEqual([]);
      expect(planGeneration({ ...base, nextPeriodIndex: 2, status: 'ACTIVE', today: d('2026-02-21') })).toEqual({
        generate: [2],
        skip: [],
        nextPeriodIndex: 3,
      });
    });

    it('is idempotent: re-running with the returned index does nothing', () => {
      const first = planGeneration({ ...base, nextPeriodIndex: 2, status: 'ACTIVE', today: d('2026-02-22') });
      const again = planGeneration({ ...base, nextPeriodIndex: first.nextPeriodIndex, status: 'ACTIVE', today: d('2026-02-22') });
      expect(again.generate).toEqual([]);
      expect(again.nextPeriodIndex).toBe(first.nextPeriodIndex);
    });

    it('catches up after missed days and stops at the end of the contract', () => {
      const plan = planGeneration({ ...base, nextPeriodIndex: 2, status: 'ACTIVE', today: d('2026-12-01') });
      expect(plan).toEqual({ generate: [2, 3], skip: [], nextPeriodIndex: 4 });
    });

    it('skips periods that started while paused and never bills them', () => {
      const plan = planGeneration({ ...base, nextPeriodIndex: 2, status: 'PAUSED', today: d('2026-03-01') });
      expect(plan).toEqual({ generate: [], skip: [2], nextPeriodIndex: 3 });
    });

    it('does nothing for an expired or cancelled contract', () => {
      expect(planGeneration({ ...base, nextPeriodIndex: 2, status: 'CANCELLED', today: d('2026-12-01') }).generate).toEqual([]);
      expect(planGeneration({ ...base, nextPeriodIndex: 2, status: 'EXPIRED', today: d('2026-12-01') }).generate).toEqual([]);
    });
  });

  describe('end of contract', () => {
    const endDate = d('2026-12-31');

    it('expires the day after the last covered day', () => {
      expect(shouldExpire(endDate, d('2026-12-31'))).toBe(false);
      expect(shouldExpire(endDate, d('2027-01-01'))).toBe(true);
    });

    it('sends the renewal reminder once, from 14 days before the end', () => {
      const r = (today: string, sent: Date | null = null, status = 'ACTIVE') =>
        shouldSendRenewalReminder({ endDate, today: d(today), status, renewalReminderSentAt: sent });
      expect(r('2026-12-16')).toBe(false);
      expect(r('2026-12-17')).toBe(true);
      expect(r('2026-12-31')).toBe(true);
      expect(r('2026-12-20', new Date())).toBe(false);
      expect(r('2026-12-20', null, 'CANCELLED')).toBe(false);
      expect(r('2027-01-01')).toBe(false);
    });
  });
});
