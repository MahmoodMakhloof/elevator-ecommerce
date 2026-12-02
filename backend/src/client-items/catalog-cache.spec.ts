import { catalogCacheHeaders, parseIdsParam } from './catalog-cache';

describe('catalogCacheHeaders — pro prices never leak through a shared cache', () => {
  it('anonymous: varies on the credentials, stays cacheable', () => {
    expect(catalogCacheHeaders(undefined)).toEqual({ Vary: 'Authorization, Cookie' });
  });
  it('signed in: private and not stored', () => {
    expect(catalogCacheHeaders('u1')).toEqual({
      Vary: 'Authorization, Cookie',
      'Cache-Control': 'private, no-store',
    });
  });
});

describe('parseIdsParam', () => {
  it('splits, trims, de-duplicates and caps at 50', () => {
    expect(parseIdsParam(undefined)).toBeUndefined();
    expect(parseIdsParam(' , ')).toBeUndefined();
    expect(parseIdsParam('a, b,a,,c')).toEqual(['a', 'b', 'c']);
    expect(parseIdsParam(['a,b', 'c'])).toEqual(['a', 'b', 'c']);
    const many = Array.from({ length: 80 }, (_, i) => `id${i}`).join(',');
    expect(parseIdsParam(many)).toHaveLength(50);
    expect(parseIdsParam('x'.repeat(65))).toBeUndefined();
  });
});
