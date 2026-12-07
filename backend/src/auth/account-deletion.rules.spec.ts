import { DeletionFacts, deletionIssues, hasBlockers } from './account-deletion.rules';

const none: DeletionFacts = {
  ordersInFlight: 0,
  cabinOrdersInFlight: 0,
  returnsOpen: 0,
  serviceRequestsActive: 0,
  walletBalance: 0,
  walletTopupsUnderReview: 0,
  openPartRequests: 0,
  financialRecords: 0,
  trader: null,
};

describe('deletionIssues', () => {
  it('lets a clean account go', () => {
    expect(deletionIssues(none)).toEqual([]);
  });

  it('blocks on open orders and wallet money either way', () => {
    const issues = deletionIssues({ ...none, ordersInFlight: 2, walletBalance: 50 }, 'en');
    expect(issues.map((i) => i.code)).toEqual(['ORDERS_IN_FLIGHT', 'WALLET_BALANCE']);
    expect(issues[0].message).toMatch(/2 store order/);
    expect(hasBlockers(issues)).toBe(true);
    expect(deletionIssues({ ...none, walletBalance: -10 }).map((i) => i.code)).toEqual(['WALLET_DEBT']);
  });

  it('only warns about open requests and kept financial records, in Arabic by default', () => {
    const issues = deletionIssues({ ...none, openPartRequests: 1, financialRecords: 3 });
    expect(issues.every((i) => i.severity === 'WARN')).toBe(true);
    expect(hasBlockers(issues)).toBe(false);
    expect(issues[0].message).toMatch(/طلب قطعة/);
  });

  it('blocks a trader with assigned orders or commission due and warns about offers', () => {
    const issues = deletionIssues({
      ...none,
      trader: { subOrdersInFlight: 1, returnsOpen: 0, cabinOrdersInFlight: 0, commissionBalance: 12.5, activeOffers: 4 },
    });
    expect(issues.map((i) => `${i.code}:${i.severity}`)).toEqual([
      'TRADER_ORDERS_IN_FLIGHT:BLOCK',
      'TRADER_COMMISSION_DUE:BLOCK',
      'ACTIVE_OFFERS:WARN',
    ]);
  });

  it('blocks on tenders awaiting a decision and active maintenance contracts', () => {
    const issues = deletionIssues({ ...none, tendersOpen: 1, activeServiceContracts: 2 }, 'en');
    expect(issues.map((i) => `${i.code}:${i.severity}`)).toEqual(['TENDERS_OPEN:BLOCK', 'SERVICE_CONTRACTS_ACTIVE:BLOCK']);
    expect(hasBlockers(issues)).toBe(true);
  });

  it('warns that open jobs are cancelled and the provider profile is hidden with offers withdrawn', () => {
    const issues = deletionIssues({ ...none, openServiceJobs: 2, provider: { activeOffers: 3, activeBids: 1 } });
    expect(issues.map((i) => `${i.code}:${i.severity}`)).toEqual(['OPEN_SERVICE_JOBS:WARN', 'PROVIDER_PROFILE_HIDDEN:WARN']);
    expect(hasBlockers(issues)).toBe(false);
    expect(issues[0].message).toMatch(/طلب فني/);
  });

  it('points a wallet balance to the withdrawal request', () => {
    const [ar] = deletionIssues({ ...none, walletBalance: 10 });
    expect(ar.message).toContain('سحب');
    expect(deletionIssues({ ...none, walletBalance: 10 }, 'en')[0].message).toMatch(/Withdraw/);
  });
});
