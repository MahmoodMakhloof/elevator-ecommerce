import { pushDataFor } from '../notifications/notification-push-route';

describe('used-market push routes', () => {
  const n = (metadata: Record<string, unknown>) => ({ type: 'SYSTEM_ALERT', metadata, link: null, id: 'n1' });

  it('opens a listing in both apps', () => {
    for (const a of ['customer', 'trader'] as const) {
      expect(pushDataFor(n({ usedListingId: 'L1', kind: 'used.approved' }), a)).toEqual({ screen: 'used-listing', id: 'L1', notificationId: 'n1' });
    }
  });
  it('opens a wanted ad', () => {
    expect(pushDataFor(n({ usedWantedId: 'W1', kind: 'used.wantedMatch' }), 'customer')).toEqual({ screen: 'used-wanted', id: 'W1', notificationId: 'n1' });
    expect(pushDataFor(n({ usedWantedId: 'W1' }), 'trader').screen).toBe('used-wanted');
  });
  it('opens my contacts for a rating reminder', () => {
    expect(pushDataFor(n({ usedRevealId: 'R1', usedListingId: 'L1', kind: 'used.rateSeller' }), 'customer')).toEqual({
      screen: 'used-contacts',
      listingId: 'L1',
      notificationId: 'n1',
    });
  });
  it('leaves other notifications alone', () => {
    expect(pushDataFor(n({ partRequestId: 'P1' }), 'customer').screen).toBe('request');
    expect(pushDataFor(n({ tenderId: 'T1' }), 'customer').screen).toBe('tender');
  });
});
