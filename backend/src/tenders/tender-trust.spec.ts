import { customerReliability, customerTenderRecord, followUpDue, scaleProblem, scaleView, tenderTeaser } from './tender-policy';

const NOW = new Date('2026-12-15T10:00:00Z');
const DAY = 86_400_000;

describe('tender teaser scale, customer record, follow-up', () => {
  it('scale fields are optional and validated', () => {
    expect(scaleProblem({})).toBeNull();
    expect(scaleProblem({ buildingType: 'RESIDENTIAL', floors: 12, elevatorsCount: 4, valueBand: '500K_2M' })).toBeNull();
    expect(scaleProblem({ buildingType: 'CASTLE' })).toBe('buildingType');
    expect(scaleProblem({ floors: 0 })).toBe('floors');
    expect(scaleProblem({ floors: 2.5 })).toBe('floors');
    expect(scaleProblem({ elevatorsCount: 501 })).toBe('elevatorsCount');
    expect(scaleProblem({ valueBand: 'HUGE' })).toBe('valueBand');
    expect(scaleView({ buildingType: 'junk', floors: 3 })).toEqual({ buildingType: null, floors: 3, elevatorsCount: null, valueBand: null });
  });

  it('the teaser carries the scale', () => {
    const teaser = tenderTeaser({
      id: 't1', reference: 'TN-A', title: 'T', services: ['installation'], countryCode: 'EG', regionId: null, deadline: NOW, createdAt: NOW,
      publishedAt: NOW, status: 'OPEN', entryFee: 0, currency: 'EGP', currencyDecimals: 2, buildingType: 'HOTEL', elevatorsCount: 6,
    });
    expect(teaser.scale).toEqual({ buildingType: 'HOTEL', floors: null, elevatorsCount: 6, valueBand: null });
  });

  it('award rate counts customer cancellations and stale closed tenders, not expiries', () => {
    const r = customerTenderRecord(
      [
        { status: 'AWARDED', publishedAt: NOW, closedAt: NOW, cancelledBy: null },
        { status: 'AWARDED', publishedAt: NOW, closedAt: NOW, cancelledBy: null },
        { status: 'CANCELLED', publishedAt: NOW, closedAt: null, cancelledBy: 'CUSTOMER' },
        { status: 'CANCELLED', publishedAt: NOW, closedAt: null, cancelledBy: 'ADMIN' },
        { status: 'CLOSED', publishedAt: NOW, closedAt: new Date(NOW.getTime() - 40 * DAY), cancelledBy: null },
        { status: 'CLOSED', publishedAt: NOW, closedAt: new Date(NOW.getTime() - 2 * DAY), cancelledBy: null },
        { status: 'EXPIRED_NO_BIDS', publishedAt: NOW, closedAt: null, cancelledBy: null },
        { status: 'DRAFT', publishedAt: null, closedAt: null, cancelledBy: null },
      ],
      NOW,
    );
    expect(r).toEqual({ published: 7, awarded: 2, cancelled: 1, notAwarded: 1, awardRate: 50 });
    expect(customerTenderRecord([], NOW).awardRate).toBeNull();
  });

  it('follow-up once, N days after the award; 0 days = off', () => {
    const t = { status: 'AWARDED' as const, awardedAt: new Date(NOW.getTime() - 31 * DAY), followUpAt: null };
    expect(followUpDue(t, 30, NOW)).toBe(true);
    expect(followUpDue(t, 0, NOW)).toBe(false);
    expect(followUpDue({ ...t, followUpAt: NOW }, 30, NOW)).toBe(false);
    expect(followUpDue({ ...t, awardedAt: new Date(NOW.getTime() - 5 * DAY) }, 30, NOW)).toBe(false);
  });

  it('customer reliability average', () => {
    expect(customerReliability([])).toEqual({ count: 0, average: null });
    expect(customerReliability([5, 4, 4, 9])).toEqual({ count: 3, average: 4.3 });
  });
});
