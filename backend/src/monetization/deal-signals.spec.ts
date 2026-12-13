import { summarizeDealSignals } from './deal-signals';

const base = { selfReported: 0, selfReportedWithAmount: 0, corroborated: 0, disputed: 0, inferredTraderOnly: 0, montraFulfilled: 0, reveals: 0, revealsNoSignal: 0 };

describe('deal signals keep self-reported and inferred apart', () => {
  it('lower bound is only what customers said; upper bound adds the inferred, never merged into one number', () => {
    const s = summarizeDealSignals({ ...base, selfReported: 8, corroborated: 5, disputed: 1, inferredTraderOnly: 4, reveals: 40, revealsNoSignal: 20 });
    expect(s.lowerBound).toBe(8);
    expect(s.upperBound).toBe(12);
    expect(s.selfOnly).toBe(2);
    expect(s.answerRatePct).toBe(20);
    expect(s.corroboratedPct).toBe(62.5);
  });

  it('Montra-fulfilled deals count in neither bound', () => {
    const s = summarizeDealSignals({ ...base, selfReported: 2, montraFulfilled: 7, reveals: 10 });
    expect(s.lowerBound).toBe(2);
    expect(s.upperBound).toBe(2);
    expect(s.montraFulfilled).toBe(7);
  });

  it('is honest with no data: null rates, not zero or 100', () => {
    const s = summarizeDealSignals(base);
    expect(s.answerRatePct).toBeNull();
    expect(s.corroboratedPct).toBeNull();
    expect(s.lowerBound).toBe(0);
  });

  it('selfOnly never goes negative when counts overlap oddly', () => {
    expect(summarizeDealSignals({ ...base, selfReported: 1, corroborated: 1, disputed: 1 }).selfOnly).toBe(0);
  });
});
