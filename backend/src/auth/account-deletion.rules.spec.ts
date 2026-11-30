import { DeletionFacts, deletionIssues, hasBlockers } from './account-deletion.rules';

const none: DeletionFacts = {
  ordersInFlight: 0,
  projectOrdersInFlight: 0,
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
      trader: { subOrdersInFlight: 1, returnsOpen: 0, cabinOrdersInFlight: 0, projectOrdersInFlight: 0, commissionBalance: 12.5, activeOffers: 4 },
    });
    expect(issues.map((i) => `${i.code}:${i.severity}`)).toEqual([
      'TRADER_ORDERS_IN_FLIGHT:BLOCK',
      'TRADER_COMMISSION_DUE:BLOCK',
      'ACTIVE_OFFERS:WARN',
    ]);
  });
});
