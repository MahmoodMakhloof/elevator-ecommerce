import { BadRequestException } from '@nestjs/common';
import { cabinBucket, parseInboxFilters, partRequestBucket, subOrderBucket, tenderBucket } from './business-inbox.service';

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
