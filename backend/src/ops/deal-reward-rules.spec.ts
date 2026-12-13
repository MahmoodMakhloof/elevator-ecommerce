import { DEAL_REWARD_MAX_PER_DEAL, cashableBalance, decideDealReward, sweepWindow, validateDealRewardAmounts } from './deal-reward-rules';
import { SETTINGS_REGISTRY, validateSettingValue } from '../settings/settings-registry';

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

describe('the reward is small, capped and not cashable by default (audit B-4)', () => {
  const amounts = SETTINGS_REGISTRY.find((d) => d.key === 'dealReward.amounts')!;
  const cap = SETTINGS_REGISTRY.find((d) => d.key === 'dealReward.monthlyCap')!;
  const withdrawable = SETTINGS_REGISTRY.find((d) => d.key === 'dealReward.withdrawable')!;

  it('ships off: empty amounts, no cost', () => {
    expect(amounts.defaultValue).toBe('{}');
    expect(validateDealRewardAmounts('{}')).toBeNull();
  });

  it('accepts a small amount per country and refuses a typo or a big one', () => {
    expect(validateDealRewardAmounts('{"EG": 10}')).toBeNull();
    expect(validateDealRewardAmounts(`{"EG": ${DEAL_REWARD_MAX_PER_DEAL}}`)).toBeNull();
    expect(validateDealRewardAmounts(`{"EG": ${DEAL_REWARD_MAX_PER_DEAL + 1}}`)).not.toBeNull();
    expect(validateDealRewardAmounts('{"EG": 1000}')).not.toBeNull();
    expect(validateDealRewardAmounts('{"EG": -5}')).not.toBeNull();
    expect(validateDealRewardAmounts('{"EG": "ten"}')).not.toBeNull();
    expect(validateDealRewardAmounts('{"EGYPT": 10}')).not.toBeNull();
    expect(validateDealRewardAmounts('[10]')).not.toBeNull();
    expect(validateDealRewardAmounts('nope')).not.toBeNull();
  });

  it('is enforced on save through the registry', () => {
    expect(validateSettingValue(amounts, '{"EG": 5}')).toBeNull();
    expect(validateSettingValue(amounts, '{"EG": 5000}')).not.toBeNull();
  });

  it('caps the rewards per customer per month at 20, so the worst case is bounded', () => {
    expect(cap.max).toBe(20);
    expect(validateSettingValue(cap, '21')).not.toBeNull();
    expect(validateSettingValue(cap, '5')).toBeNull();
    expect(DEAL_REWARD_MAX_PER_DEAL * (cap.max ?? 0)).toBeLessThanOrEqual(2000);
  });

  it('is not withdrawable unless switched on, and a withdrawal then leaves rewards behind', () => {
    expect(withdrawable.defaultValue).toBe('0');
    expect(cashableBalance(100, 40)).toBe(60);
    expect(cashableBalance(30, 40)).toBe(0);
  });
});
