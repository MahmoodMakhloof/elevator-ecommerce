import { SELF_PUSHED_TYPES, pushDataFor, pushRouteFor } from './notification-push-route';

describe('pushRouteFor — customer', () => {
  const c = (type: string, metadata: any, link?: string) => pushRouteFor({ type, metadata, link }, 'customer');

  it.each([
    ['store order (deposit / receipt / status)', c('SYSTEM_ALERT', { orderId: 'o1' }), { screen: 'store-order', id: 'o1', extra: { orderId: 'o1' } }],
    ['sub-order status with parent order', c('ORDER_STATUS_CHANGED', { subOrderId: 's1', orderId: 'o1' }), { screen: 'store-order', id: 'o1', extra: { orderId: 'o1' } }],
    ['return', c('RETURN_STATUS_UPDATED', { returnId: 'r1', status: 'APPROVED' }), { screen: 'store-return', id: 'r1', extra: { returnId: 'r1' } }],
    ['wallet', c('PAYMENT_RECEIVED', { transactionId: 'tx1', reason: 'TOPUP' }), { screen: 'wallet' }],
    [
      'wallet withdrawal paid / rejected',
      c('SYSTEM_ALERT', { withdrawalId: 'w1', kind: 'WALLET_WITHDRAWAL' }, '/account/wallet'),
      { screen: 'wallet', id: 'w1', extra: { withdrawalId: 'w1', tab: 'withdrawals' } },
    ],
    ['wallet by account link only', c('SYSTEM_ALERT', {}, '/account/wallet'), { screen: 'wallet' }],
    ['finance queue alert is not routed', c('SYSTEM_ALERT', { withdrawalId: 'w1', kind: 'WALLET_WITHDRAWAL' }, '/dashboard/wallet/withdrawals?id=w1'), null],
    ['project order', c('ORDER_STATUS_CHANGED', { projectOrderId: 'po1', projectId: 'p1' }), { screen: 'project', id: 'p1' }],
    [
      'published project quote',
      c('QUOTE_REQUEST_ANSWERED', { projectId: 'p1', quoteId: 'pq1' }, '/projects/p1'),
      { screen: 'project', id: 'p1' },
    ],
    ['project quote without its project falls through', c('QUOTE_REQUEST_ANSWERED', { quoteId: 'pq1' }), null],
    ['archived quote request falls through', c('QUOTE_REQUEST_ANSWERED', { quoteRequestId: 'q1' }), null],
    ['service request', c('SERVICE_REQUEST_UPDATED', { serviceRequestId: 'sr1' }), { screen: 'service-request', id: 'sr1' }],
    ['maintenance', c('SERVICE_REQUEST_UPDATED', { maintenanceSubscriptionId: 'm1' }), { screen: 'maintenance', id: 'm1' }],
    ['cabin order', c('ORDER_STATUS_CHANGED', { cabinOrderId: 'cab1' }), { screen: 'cabin-order', id: 'cab1' }],
    ['cabin order by link only', c('SYSTEM_ALERT', {}, '/cabin-orders/cab2'), { screen: 'cabin-order', id: 'cab2' }],
    ['abandoned cabin design', c('SYSTEM_ALERT', { cabinDesignId: 'd1', kind: 'CABIN_DESIGN_REMINDER' }, '/studio/designs?design=d1'), { screen: 'cabin-designs', id: 'd1' }],
    ['verification', c('PRO_VERIFICATION_REVIEWED', null), { screen: 'verification' }],
    ['part request offers', c('PART_OFFER_RECEIVED', { partRequestId: 'pr1', offerId: 'of1' }), { screen: 'request', id: 'pr1' }],
    ['support reply', c('SUPPORT_TICKET_UPDATED', { ticketId: 't1', messageId: 'm' }), { screen: 'support-ticket', id: 't1' }],
    ['support by link only', c('SUPPORT_TICKET_UPDATED', {}, '/support/t2'), { screen: 'support-ticket', id: 't2' }],
  ])('%s', (_label, actual, expected) => {
    expect(actual).toEqual(expected);
  });

  it('prefers the return over its order', () => {
    expect(c('RETURN_STATUS_UPDATED', { returnId: 'r1', orderId: 'o1' })?.screen).toBe('store-return');
  });

  it('returns null when nothing identifies a screen', () => {
    expect(c('SYSTEM_ALERT', { unblockedBy: 'a1' })).toBeNull();
    expect(c('SYSTEM_ALERT', null)).toBeNull();
    expect(c('SYSTEM_ALERT', 'garbage')).toBeNull();
    // A sub-order id alone is not an order id: no store-order guess.
    expect(c('ORDER_STATUS_CHANGED', { subOrderId: 's1' })).toBeNull();
  });
});

describe('pushRouteFor — trader / factory', () => {
  const t = (type: string, metadata: any, link?: string) => pushRouteFor({ type, metadata, link }, 'trader');

  it.each([
    ['assigned sub-order', t('ORDER_CREATED', { subOrderId: 's1', orderId: 'o1' }), { screen: 'trader-order', id: 's1' }],
    ['cancelled sub-order', t('ORDER_STATUS_CHANGED', { orderId: 'o1', subOrderId: 's1' }), { screen: 'trader-order', id: 's1' }],
    ['new return', t('RETURN_REQUESTED', { returnId: 'r1', orderId: 'o1' }), { screen: 'trader-return', id: 'r1' }],
    [
      'archived project order opens nothing',
      t('ORDER_CREATED', { projectOrderId: 'po1', projectId: 'p1' }),
      null,
    ],
    ['cabin offer (flag)', t('ORDER_STATUS_CHANGED', { cabinOrderId: 'c1', offer: true }), { screen: 'cabin-offer', id: 'c1' }],
    ['cabin offer (timeout)', t('ORDER_STATUS_CHANGED', { cabinOrderId: 'c1', timeoutAt: '2026-12-01T00:00:00Z' }), { screen: 'cabin-offer', id: 'c1' }],
    ['cabin order', t('ORDER_STATUS_CHANGED', { cabinOrderId: 'c1' }), { screen: 'cabin-order', id: 'c1' }],
    ['cabin order by link only', t('ORDER_STATUS_CHANGED', {}, '/dashboard/cabin-orders/c2'), { screen: 'cabin-order', id: 'c2' }],
    ['support reply', t('SUPPORT_TICKET_UPDATED', { ticketId: 'k1' }), { screen: 'support-ticket', id: 'k1' }],
    ['open market request', t('PART_REQUEST_NEW', { partRequestId: 'pr1' }), { screen: 'trader-request', id: 'pr1' }],
  ])('%s', (_label, actual, expected) => {
    expect(actual).toEqual(expected);
  });

  it('returns null for balance / listing / reliability notices', () => {
    expect(t('PAYMENT_RECEIVED', { invoiceId: 'i1' }, '/dashboard/balance')).toBeNull();
    expect(t('LISTING_PRICE_FLAGGED', { listingId: 'l1' }, '/dashboard/listings')).toBeNull();
    expect(t('SYSTEM_ALERT', { reliabilityScore: 40 })).toBeNull();
    // Legacy whole-order trader notice: no sub-order id to open.
    expect(t('ORDER_STATUS_CHANGED', { orderId: 'o1' })).toBeNull();
  });
});

describe('pushDataFor', () => {
  it('carries action=deal for the «اشتريت؟» question (open market deal prompt)', () => {
    const n = {
      id: 'n7',
      type: 'SYSTEM_ALERT',
      link: '/market/requests/r1#deal',
      metadata: { kind: 'market.deal', partRequestId: 'r1', reference: 'PR-1', action: 'deal' },
    };
    expect(pushDataFor(n, 'customer')).toEqual({ screen: 'request', id: 'r1', action: 'deal', notificationId: 'n7' });
    // Other notices of the same request: no action.
    expect(pushDataFor({ ...n, metadata: { partRequestId: 'r1' } }, 'customer')).toEqual({ screen: 'request', id: 'r1', notificationId: 'n7' });
    // Unrouted: nothing to open, so no action either.
    expect(pushDataFor({ id: 'n8', type: 'SYSTEM_ALERT', metadata: { action: 'deal' } }, 'customer')).toEqual({ notificationId: 'n8' });
  });

  it('opens the project for an archived project-quote notice', () => {
    expect(
      pushDataFor({ id: 'n9', type: 'QUOTE_REQUEST_ANSWERED', metadata: { projectId: 'p1', quoteId: 'pq1' } }, 'customer'),
    ).toEqual({ screen: 'project', id: 'p1', notificationId: 'n9' });
  });

  it('flattens route + notification id into string data', () => {
    expect(pushDataFor({ id: 'n1', type: 'RETURN_REQUESTED', metadata: { returnId: 'r1' } }, 'trader')).toEqual({
      screen: 'trader-return',
      id: 'r1',
      notificationId: 'n1',
    });
    expect(pushDataFor({ id: 'n2', type: 'SYSTEM_ALERT', metadata: {} }, 'customer')).toEqual({ notificationId: 'n2' });
  });

  it('a «سحب الرصيد» answer opens the wallet withdrawals tab', () => {
    const n = { id: 'n4', type: 'SYSTEM_ALERT', link: '/account/wallet', metadata: { withdrawalId: 'w1', kind: 'WALLET_WITHDRAWAL' } };
    expect(pushDataFor(n, 'customer')).toEqual({ withdrawalId: 'w1', tab: 'withdrawals', screen: 'wallet', id: 'w1', notificationId: 'n4' });
  });

  it('keeps screen/id authoritative over extras', () => {
    const d = pushDataFor({ id: 'n3', type: 'SYSTEM_ALERT', metadata: { orderId: 'o1' } }, 'customer');
    expect(d).toEqual({ orderId: 'o1', screen: 'store-order', id: 'o1', notificationId: 'n3' });
  });
});

describe('SELF_PUSHED_TYPES', () => {
  it('lists exactly the producers that push on their own', () => {
    expect([...SELF_PUSHED_TYPES].sort()).toEqual(['PART_OFFER_RECEIVED', 'PART_REQUEST_NEW', 'PRO_VERIFICATION_REVIEWED']);
  });
});

describe('pushRouteFor — tenders for a trader bidder', () => {
  it('routes a trader-addressed tender notice to the bidder screen', () => {
    expect(pushRouteFor({ type: 'SYSTEM_ALERT', metadata: { tenderId: 't1', tenderRole: 'bidder', bidderKind: 'TRADER' } }, 'trader')).toEqual({ screen: 'tender-bid', id: 't1' });
    expect(pushRouteFor({ type: 'SYSTEM_ALERT', link: '/dashboard/tenders/t2' }, 'trader')).toEqual({ screen: 'tender-bid', id: 't2' });
  });
});

describe('pushRouteFor — open-market subscription (profit switch)', () => {
  it('routes a trader subscription notice to the plan screen', () => {
    expect(pushRouteFor({ type: 'SYSTEM_ALERT', metadata: { marketSubscriptionId: 'ms1' } }, 'trader')).toEqual({ screen: 'market-plan' });
    expect(pushRouteFor({ type: 'SYSTEM_ALERT', metadata: { planEndsAt: '2027-01-01T00:00:00.000Z' } }, 'trader')).toEqual({ screen: 'market-plan' });
    expect(pushRouteFor({ type: 'SYSTEM_ALERT', metadata: { founding: true } }, 'trader')).toEqual({ screen: 'market-plan' });
    expect(pushRouteFor({ type: 'SYSTEM_ALERT', metadata: { marketFeaturedPlacementId: 'mf1' } }, 'trader')).toEqual({ screen: 'market-featured' });
    expect(pushRouteFor({ type: 'SYSTEM_ALERT', metadata: { kind: 'market.monthly.report', monthlyReport: true } }, 'trader')).toEqual({ screen: 'market-report' });
    // A deal confirmation on one of my requests still opens the request.
    expect(pushRouteFor({ type: 'SYSTEM_ALERT', metadata: { partRequestId: 'r1', kind: 'market.dealConfirmed' } }, 'trader')).toEqual({ screen: 'trader-request', id: 'r1' });
  });
});
