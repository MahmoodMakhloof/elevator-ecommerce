import { netDues, reversedPart, summarizeCommissionRecords } from './commission-net.util';

describe('commission net-of-returns helpers', () => {
  it('netDues subtracts the reversed amount and floors at zero', () => {
    expect(Number(netDues({ margin: 100, reversedAmount: 0, status: 'ACCRUED' }))).toBe(100);
    expect(Number(netDues({ margin: 100, reversedAmount: 40, status: 'ACCRUED' }))).toBe(60);
    expect(Number(netDues({ margin: 100, reversedAmount: 130, status: 'ACCRUED' }))).toBe(0);
  });

  it('a REVERSED record carries nothing even if reversedAmount lags by a cent', () => {
    expect(Number(netDues({ margin: 100, reversedAmount: 99.99, status: 'REVERSED' }))).toBe(0);
  });

  it('reversedPart is capped at the margin', () => {
    expect(Number(reversedPart({ margin: 50, reversedAmount: 80 }))).toBe(50);
  });

  it('summary nets partial and full returns out of every status bucket', () => {
    const s = summarizeCommissionRecords([
      { margin: 100, reversedAmount: 0, status: 'ACCRUED' },
      { margin: 200, reversedAmount: 50, status: 'ACCRUED' }, // partial return
      { margin: 300, reversedAmount: 300, status: 'REVERSED' }, // full return
      { margin: 400, reversedAmount: 100, status: 'INVOICED' },
      { margin: 500, reversedAmount: 0, status: 'PAID' },
      { margin: 60, reversedAmount: 10, status: 'WAIVED' },
    ]);
    expect(s.totalAccrued).toBe(250);
    expect(s.totalInvoiced).toBe(300);
    expect(s.totalPaid).toBe(500);
    expect(s.totalWaived).toBe(50);
    expect(s.totalGross).toBe(1560);
    expect(s.totalReversed).toBe(460);
    expect(s.totalCommissions).toBe(1100);
    expect(s.recordCount).toBe(6);
  });
});
