import {
  CART_SHARE_MAX_LINES,
  CART_SHARE_TTL_MS,
  cartShareExpiry,
  cartShareUrl,
  generateCartShareToken,
  isCartShareExpired,
  isValidCartShareToken,
  normalizeCartShareLines,
} from './cart-share.util';

describe('cart share tokens', () => {
  it('are 22 url-safe chars (128 random bits) and never repeat', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 500; i++) {
      const t = generateCartShareToken();
      expect(isValidCartShareToken(t)).toBe(true);
      seen.add(t);
    }
    expect(seen.size).toBe(500);
  });

  it('rejects anything that is not token-shaped (no DB lookup for junk)', () => {
    for (const bad of ['', 'short', 'a'.repeat(23), "'; DROP TABLE x;--aaaaa", 'aaaaaaaaaaaaaaaaaaaaa/', null, 42]) {
      expect(isValidCartShareToken(bad)).toBe(false);
    }
  });

  it('expire after 7 days, exactly at the boundary', () => {
    const now = new Date('2026-09-30T10:00:00Z');
    const exp = cartShareExpiry(now);
    expect(CART_SHARE_TTL_MS).toBe(7 * 24 * 3_600_000);
    expect(exp.getTime() - now.getTime()).toBe(CART_SHARE_TTL_MS);
    expect(isCartShareExpired(exp, new Date(exp.getTime() - 1))).toBe(false);
    expect(isCartShareExpired(exp, exp)).toBe(true);
  });

  it('builds the storefront URL from the configured site', () => {
    expect(cartShareUrl('https://montralift.com/', 'AbCdEfGhIjKlMnOpQrStUv')).toBe(
      'https://montralift.com/cart/share/AbCdEfGhIjKlMnOpQrStUv',
    );
  });
});

describe('normalizeCartShareLines', () => {
  it('keeps valid lines, merges duplicates and clamps quantities', () => {
    expect(
      normalizeCartShareLines([
        { itemId: 'a', qty: 2 },
        { itemId: 'a', quantity: 3 },
        { itemId: 'b', qty: 0 },
        { itemId: 'c', qty: 2.7 },
        { itemId: 'd', qty: 100000 },
        { itemId: 'e' },
      ]),
    ).toEqual([
      { itemId: 'a', quantity: 5 },
      { itemId: 'b', quantity: 1 },
      { itemId: 'c', quantity: 2 },
      { itemId: 'd', quantity: 999 },
      { itemId: 'e', quantity: 1 },
    ]);
  });

  it('drops junk and caps the number of lines', () => {
    expect(normalizeCartShareLines('nope')).toEqual([]);
    expect(normalizeCartShareLines([null, 1, { itemId: 5 }, { itemId: 'x y' }, { itemId: '' }])).toEqual([]);
    const many = Array.from({ length: 50 }, (_, i) => ({ itemId: `i${i}` }));
    expect(normalizeCartShareLines(many)).toHaveLength(CART_SHARE_MAX_LINES);
  });
});
