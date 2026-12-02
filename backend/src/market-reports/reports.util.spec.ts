import { hideTargetFor, moderationReason, reporterSide } from './reports.util';

describe('market report rules', () => {
  it('customers report offers and traders; traders report requests and customers', () => {
    expect(reporterSide('OFFER')).toBe('CUSTOMER');
    expect(reporterSide('TRADER')).toBe('CUSTOMER');
    expect(reporterSide('REQUEST')).toBe('TRADER');
    expect(reporterSide('CUSTOMER')).toBe('TRADER');
  });

  it('"hide content" hides the offer for customer reports and the request for trader reports', () => {
    expect(hideTargetFor({ targetType: 'OFFER', offerId: 'o', requestId: 'r' })).toEqual({ kind: 'offer', id: 'o' });
    expect(hideTargetFor({ targetType: 'TRADER', offerId: 'o', requestId: 'r' })).toEqual({ kind: 'offer', id: 'o' });
    expect(hideTargetFor({ targetType: 'CUSTOMER', offerId: null, requestId: 'r' })).toEqual({ kind: 'request', id: 'r' });
    expect(hideTargetFor({ targetType: 'TRADER', offerId: null, requestId: 'r' })).toBeNull();
  });

  it('uses the admin note as the moderation reason, else the report reason', () => {
    expect(moderationReason('SPAM', ' مكرر ')).toBe('مكرر');
    expect(moderationReason('SPAM', null)).toBe('report: SPAM');
  });
});
