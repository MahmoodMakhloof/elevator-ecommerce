import {
  CLIENT_EVENT_NAMES,
  EVENT_CATALOGUE,
  MAX_PROPS_BYTES,
  SERVER_EVENT_NAMES,
  cleanEvent,
  isRejection,
  isValidId,
  normalizeAnonymousId,
  normalizeCountry,
  sanitizeRoute,
} from './event-catalogue';

const NOW = new Date('2026-12-03T12:00:00Z');

describe('event catalogue', () => {
  it('uses lower-case dotted snake names and declares sources and labels', () => {
    for (const [name, spec] of Object.entries(EVENT_CATALOGUE)) {
      expect(name).toMatch(/^[a-z][a-z_]*(\.[a-z][a-z_]*)?$/);
      expect(name.length).toBeLessThanOrEqual(64);
      expect(spec.sources.length).toBeGreaterThan(0);
      expect(spec.label.length).toBeGreaterThan(0);
    }
  });

  it('keeps the deal / funnel events server-only so clients cannot forge the north-star', () => {
    for (const n of ['deal.answered', 'market.request_posted', 'market.offer_sent', 'market.contact_revealed', 'store.order_paid'] as const) {
      expect(SERVER_EVENT_NAMES).toContain(n);
      expect(CLIENT_EVENT_NAMES).not.toContain(n);
    }
    expect(cleanEvent({ name: 'deal.answered', props: { market: 'OPEN', outcome: 'BOUGHT' } }, 'client', NOW)).toEqual({ rejected: 'SOURCE_NOT_ALLOWED' });
  });

  it('rejects unknown names (including prototype keys)', () => {
    expect(cleanEvent({ name: 'made_up' }, 'client', NOW)).toEqual({ rejected: 'UNKNOWN_EVENT' });
    expect(cleanEvent({ name: 'toString' }, 'client', NOW)).toEqual({ rejected: 'UNKNOWN_EVENT' });
    expect(cleanEvent({ name: 42 as unknown as string }, 'client', NOW)).toEqual({ rejected: 'UNKNOWN_EVENT' });
  });

  it('whitelists props per event and drops malformed or undeclared ones', () => {
    const e = cleanEvent(
      { name: 'store.cart_added', props: { itemId: '3f2a8c1e-1111-4222-8333-944455556666', quantity: 2, email: 'a@b.co', note: 'free text' } },
      'client',
      NOW,
    );
    if (isRejection(e)) throw new Error('rejected');
    expect(e.props).toEqual({ itemId: '3f2a8c1e-1111-4222-8333-944455556666', quantity: 2 });
    expect(e.dropped.sort()).toEqual(['email', 'note']);
  });

  it('never stores a phone number or e-mail in an id or enum prop', () => {
    expect(isValidId('201001234567')).toBe(false);
    expect(isValidId('+201001234567')).toBe(false);
    expect(isValidId('a@b.com')).toBe(false);
    expect(isValidId('x201001234567')).toBe(false);
    expect(isValidId('PR-7K2Q9A')).toBe(true);
    const e = cleanEvent({ name: 'market.offer_viewed', props: { requestId: '01001234567', offerId: 'PR-1' } }, 'client', NOW);
    if (isRejection(e)) throw new Error('rejected');
    expect(e.props).toEqual({ offerId: 'PR-1' });
    const s = cleanEvent({ name: 'search_performed', props: { area: 'call me 0100', results: 3 } }, 'client', NOW);
    if (isRejection(s)) throw new Error('rejected');
    expect(s.props).toEqual({ results: 3 });
  });

  it('bounds integers and requires real booleans', () => {
    const e = cleanEvent({ name: 'store.cart_added', props: { quantity: 1e9 } }, 'client', NOW);
    if (isRejection(e)) throw new Error('rejected');
    expect(e.props).toBeNull();
    const b = cleanEvent({ name: 'app_opened', props: { coldStart: 'yes' } }, 'client', NOW);
    if (isRejection(b)) throw new Error('rejected');
    expect(b.props).toBeNull();
  });

  it('checks timestamps: too old rejected, future clamped to now, missing = now', () => {
    expect(cleanEvent({ name: 'app_opened', occurredAt: '2026-11-01T00:00:00Z' }, 'client', NOW)).toEqual({ rejected: 'BAD_TIMESTAMP' });
    expect(cleanEvent({ name: 'app_opened', occurredAt: 'garbage' }, 'client', NOW)).toEqual({ rejected: 'BAD_TIMESTAMP' });
    const fut = cleanEvent({ name: 'app_opened', occurredAt: '2027-01-01T00:00:00Z' }, 'client', NOW);
    if (isRejection(fut)) throw new Error('rejected');
    expect(fut.occurredAt).toEqual(NOW);
    const ms = cleanEvent({ name: 'app_opened', occurredAt: NOW.getTime() - 60_000 }, 'client', NOW);
    if (isRejection(ms)) throw new Error('rejected');
    expect(ms.occurredAt.getTime()).toBe(NOW.getTime() - 60_000);
  });

  it('caps the serialized props size', () => {
    expect(MAX_PROPS_BYTES).toBeLessThanOrEqual(2048);
    // Every declared prop at its longest still fits: the cap is a guard, not a limit real events hit.
    const longId = `a${'b'.repeat(63)}`;
    const e = cleanEvent({ name: 'market.offer_viewed', props: { requestId: longId, offerId: longId } }, 'client', NOW);
    expect(isRejection(e)).toBe(false);
  });

  it('sanitizes routes: ids become :id, query and hash dropped, personal data refused', () => {
    expect(sanitizeRoute('/request/3f2a8c1e-1111-4222-8333-944455556666/offer/9?x=1#y')).toBe('/request/:id/offer/9');
    expect(sanitizeRoute('/orders/ORD-12345')).toBe('/orders/:id');
    expect(sanitizeRoute('/used-market/listing/123456')).toBe('/used-market/listing/:id');
    expect(sanitizeRoute('(tabs)/index')).toBe('/(tabs)/index');
    expect(sanitizeRoute('/request/[id]')).toBe('/request/[id]');
    expect(sanitizeRoute('/u/a@b.com')).toBeNull();
    expect(sanitizeRoute('/search/مصعد')).toBeNull();
    expect(sanitizeRoute(5)).toBeNull();
  });

  it('normalizes country and anonymous ids', () => {
    expect(normalizeCountry('eg')).toBe('EG');
    expect(normalizeCountry('EGY')).toBeNull();
    expect(normalizeAnonymousId('abc')).toBeNull();
    expect(normalizeAnonymousId('a1b2c3d4e5f6')).toBe('a1b2c3d4e5f6');
    expect(normalizeAnonymousId('a1b2 c3d4e5f6')).toBeNull();
  });
});

describe('client SDK copies of the catalogue', () => {
  // The web apps and @montra/core carry a typed copy of the client event names
  // (no shared package is deployable yet). Keep them identical to the catalogue.
  const fs = require('fs') as typeof import('fs');
  const path = require('path') as typeof import('path');
  const root = path.resolve(__dirname, '../../..');
  const copies = [
    'frontend-client/lib/analytics/usage.tsx',
    'frontend-trader/lib/analytics/usage.tsx',
    'frontend-admin/lib/analytics/usage.tsx',
    'mobile/packages/core/src/analytics.ts',
  ];
  for (const rel of copies) {
    it(`${rel} lists exactly the client events`, () => {
      const file = path.join(root, rel);
      if (!fs.existsSync(file)) return; // backend-only checkout
      const src = fs.readFileSync(file, 'utf8');
      const block = /export type UsageEventName =([\s\S]*?);/.exec(src)?.[1] ?? '';
      const names = [...block.matchAll(/['"]([a-z_.]+)['"]/g)].map((m) => m[1]).sort();
      expect(names).toEqual([...CLIENT_EVENT_NAMES].sort());
    });
  }
});

describe('route tokens', () => {
  it('replaces long opaque segments (share tokens) too', () => {
    expect(sanitizeRoute('/cart/share/abcdefghijklmnopqrstuvwxyzab')).toBe('/cart/share/:id');
  });
});
