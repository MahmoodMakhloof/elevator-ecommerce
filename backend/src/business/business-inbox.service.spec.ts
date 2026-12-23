import { BadRequestException } from '@nestjs/common';
import { BusinessInboxService, cabinBucket, orderPreview, parseInboxFilters, partRequestBucket, subOrderBucket, tenderBucket } from './business-inbox.service';

describe('inbox status buckets', () => {
  it('sub-orders: assigned work is NEW, in flight ACTIVE, delivered DONE, refused/cancelled CLOSED', () => {
    expect(subOrderBucket('ASSIGNED')).toBe('NEW');
    expect(subOrderBucket('SHIPPED')).toBe('ACTIVE');
    expect(subOrderBucket('DELIVERED')).toBe('DONE');
    expect(subOrderBucket('REJECTED')).toBe('CLOSED');
    expect(subOrderBucket('SOMETHING_NEW')).toBe('CLOSED');
  });

  it('part requests: unanswered NEW, answered ACTIVE, closed DONE, expired CLOSED', () => {
    expect(partRequestBucket('OPEN', false)).toBe('NEW');
    expect(partRequestBucket('OPEN', true)).toBe('ACTIVE');
    expect(partRequestBucket('CLOSED', true)).toBe('DONE');
    expect(partRequestBucket('EXPIRED', false)).toBe('CLOSED');
  });

  it('cabin orders: a live offer is NEW; only the accepting manufacturer sees it as ACTIVE/DONE', () => {
    expect(cabinBucket('PENDING', 'PENDING', false)).toBe('NEW');
    expect(cabinBucket('ACCEPTED', 'PROCESSING', true)).toBe('ACTIVE');
    expect(cabinBucket('ACCEPTED', 'DELIVERED', true)).toBe('DONE');
    expect(cabinBucket('ACCEPTED', 'CANCELLED', true)).toBe('CLOSED');
    expect(cabinBucket('ACCEPTED', 'PROCESSING', false)).toBe('CLOSED');
    expect(cabinBucket('REJECTED', 'PENDING', false)).toBe('CLOSED');
  });

  it('tenders: open ACTIVE, awarded DONE, cancelled/expired CLOSED', () => {
    expect(tenderBucket('OPEN')).toBe('ACTIVE');
    expect(tenderBucket('AWARDED')).toBe('DONE');
    expect(tenderBucket('EXPIRED_NO_BIDS')).toBe('CLOSED');
  });
});

describe('parseInboxFilters', () => {
  it('accepts known values and blanks', () => {
    expect(parseInboxFilters('NEW', 'TENDER')).toEqual({ bucket: 'NEW', kind: 'TENDER' });
    expect(parseInboxFilters(undefined, '')).toEqual({});
  });
  it('rejects unknown values with 400', () => {
    expect(() => parseInboxFilters('nope')).toThrow(BadRequestException);
    expect(() => parseInboxFilters(undefined, 'ORDER')).toThrow(BadRequestException);
    expect(() => parseInboxFilters(['NEW'] as any)).toThrow(BadRequestException);
  });
});

describe('store-order rows say what was ordered', () => {
  const item = { name: 'Contactor 32A', nameAr: 'كونتاكتور 32 أمبير', images: ['/uploads/c.webp', '/uploads/d.webp'] };

  it('takes the first line: names, first photo, quantity, number of lines', () => {
    expect(orderPreview({ quantity: 4, item }, 3)).toEqual({ name: 'Contactor 32A', nameAr: 'كونتاكتور 32 أمبير', image: '/uploads/c.webp', quantity: 4, lines: 3 });
  });

  it('no photo is null; a removed item or an order with no lines has no preview', () => {
    expect(orderPreview({ quantity: 1, item: { ...item, images: null } }, 1)?.image).toBeNull();
    expect(orderPreview({ quantity: 1, item: { ...item, images: [] } }, 1)?.image).toBeNull();
    expect(orderPreview({ quantity: 1, item: { ...item, images: [{ url: 'x' }] } }, 1)?.image).toBeNull();
    expect(orderPreview({ quantity: 1, item: null }, 1)).toBeNull();
    expect(orderPreview(undefined, 0)).toBeNull();
  });

  it('list() adds it to store orders, scoped to the business, with no price or customer data', async () => {
    const createdAt = new Date('2026-12-23T08:00:00Z');
    const findMany = jest.fn().mockResolvedValue([
      { id: 's1', status: 'ASSIGNED', createdAt, order: { orderNumber: 'MO-1' }, subOrderItems: [{ orderItem: { quantity: 4, item } }], _count: { subOrderItems: 1 } },
      { id: 's2', status: 'ASSIGNED', createdAt, order: { orderNumber: 'MO-2' }, subOrderItems: [], _count: { subOrderItems: 0 } },
    ]);
    const service = new BusinessInboxService({ subOrder: { findMany, count: jest.fn().mockResolvedValue(2) } } as any);
    const out = await service.list('t1', { supplier: true, cabinManufacturer: false }, { page: 1, limit: 20, bucket: 'NEW', kind: 'PART_ORDER' });
    expect(out.items.map((i) => i.preview)).toEqual([{ name: 'Contactor 32A', nameAr: 'كونتاكتور 32 أمبير', image: '/uploads/c.webp', quantity: 4, lines: 1 }, null]);
    expect(out.items[0].title).toBe('Order MO-1');
    const query = findMany.mock.calls[0][0];
    expect(query.where.traderId).toBe('t1');
    expect(JSON.stringify(query.select)).not.toMatch(/price|total|client|customer|margin/i);
  });
});
