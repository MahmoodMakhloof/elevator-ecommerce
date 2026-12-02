import { BadRequestException } from '@nestjs/common';
import { parseOptionalLimit, parsePageQuery, paged } from './pagination.util';

describe('parsePageQuery', () => {
  it('returns null without page (plain-array response)', () => {
    expect(parsePageQuery()).toBeNull();
    expect(parsePageQuery('', '')).toBeNull();
    expect(parsePageQuery(undefined, '50')).toBeNull();
  });

  it('defaults limit to 20 and computes skip', () => {
    expect(parsePageQuery('1')).toEqual({ page: 1, limit: 20, skip: 0 });
    expect(parsePageQuery('3', '25')).toEqual({ page: 3, limit: 25, skip: 50 });
    expect(parsePageQuery(2, 100)).toEqual({ page: 2, limit: 100, skip: 100 });
  });

  it.each([
    ['0', undefined],
    ['-1', undefined],
    ['1.5', undefined],
    ['abc', undefined],
    ['1', '0'],
    ['1', '101'],
    ['1', 'x'],
  ])('rejects page=%p limit=%p', (page, limit) => {
    expect(() => parsePageQuery(page, limit)).toThrow(BadRequestException);
  });

  it('still validates limit when page is absent', () => {
    expect(() => parsePageQuery(undefined, '500')).toThrow(BadRequestException);
  });

  it('rejects repeated params (arrays)', () => {
    expect(() => parsePageQuery(['1', '2'] as any)).toThrow(BadRequestException);
  });
});

describe('parseOptionalLimit', () => {
  it('is undefined when absent and validated when present', () => {
    expect(parseOptionalLimit(undefined)).toBeUndefined();
    expect(parseOptionalLimit('')).toBeUndefined();
    expect(parseOptionalLimit('50', 200)).toBe(50);
    expect(() => parseOptionalLimit('201', 200)).toThrow(BadRequestException);
    expect(() => parseOptionalLimit('0')).toThrow(BadRequestException);
  });
});

describe('paged', () => {
  it('builds the page envelope', () => {
    expect(paged([1, 2], 7, { page: 2, limit: 2, skip: 2 })).toEqual({ items: [1, 2], total: 7, page: 2, limit: 2 });
  });
});
