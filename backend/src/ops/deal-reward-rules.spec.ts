import { cashableBalance, decideDealReward, sweepWindow } from './deal-reward-rules';

const base = {
  amount: 10,
  boughtFromRevealedTrader: true,
  ratedCounted: true,
  traderSaysNotSold: false,
  paidThisMonth: 0,
  monthlyCap: 5,
  walletCurrency: 'EGP',
  countryCurrency: 'EGP',
};

describe('deal confirmation reward rules', () => {
  it('pays a rated purchase', () => expect(decideDealReward(base)).toEqual({ action: 'PAY', amount: 10 }));
  it('is off where no amount is set', () => expect(decideDealReward({ ...base, amount: null })).toEqual({ action: 'SKIP' }));
  it('needs a purchase from a revealed trader', () => expect(decideDealReward({ ...base, boughtFromRevealedTrader: false })).toEqual({ action: 'SKIP' }));
  it('waits for the rating', () => expect(decideDealReward({ ...base, ratedCounted: false })).toEqual({ action: 'WAIT' }));
  it('holds a disputed deal', () =>
    expect(decideDealReward({ ...base, traderSaysNotSold: true })).toEqual({ action: 'STOP', status: 'HELD', reason: 'TRADER_DISPUTE' }));
  it('caps per month', () =>
    expect(decideDealReward({ ...base, paidThisMonth: 5 })).toEqual({ action: 'STOP', status: 'CAPPED', reason: 'MONTHLY_CAP' }));
  it('never pays into a wallet of another currency', () =>
    expect(decideDealReward({ ...base, walletCurrency: 'SAR' })).toEqual({ action: 'STOP', status: 'HELD', reason: 'CURRENCY_MISMATCH' }));
  it('lets an admin pay a held or capped one', () => {
    expect(decideDealReward({ ...base, traderSaysNotSold: true, paidThisMonth: 9, adminApproved: true })).toEqual({ action: 'PAY', amount: 10 });
  });
  it('still refuses a currency mismatch for an admin', () =>
    expect(decideDealReward({ ...base, walletCurrency: 'SAR', adminApproved: true }).action).toBe('STOP'));
  it('computes the sweep window', () => {
    const now = new Date('2026-12-10T12:00:00Z');
    const w = sweepWindow(now, 72, 14);
    expect(w.to.toISOString()).toBe('2026-12-07T12:00:00.000Z');
    expect(w.from.toISOString()).toBe('2026-11-26T12:00:00.000Z');
  });
  it('keeps non-cashable credit out of a withdrawal', () => {
    expect(cashableBalance(100, 30)).toBe(70);
    expect(cashableBalance(20, 30)).toBe(0);
    expect(cashableBalance(50, 0)).toBe(50);
  });
});
