import {
  routePath,
  studioScopeAllows,
  tokenAllowedFor,
  unverifiedScope,
  UsedJtiRegistry,
  STUDIO_EXCHANGE_SCOPE,
  STUDIO_SCOPE,
} from './studio-session';

/** Unsigned JWT-shaped string with the given payload (scope checks never verify). */
const jwt = (payload: object) =>
  ['e30', Buffer.from(JSON.stringify(payload)).toString('base64url'), 'sig'].join('.');

describe('studio-scoped sessions', () => {
  it('limits a studio session to cabin routes and GET /auth/me', () => {
    expect(studioScopeAllows('GET', '/cabin/designs')).toBe(true);
    expect(studioScopeAllows('POST', '/cabin/designs/abc/submit')).toBe(true);
    expect(studioScopeAllows('GET', '/auth/me')).toBe(true);
    expect(studioScopeAllows('PATCH', '/auth/me')).toBe(false);
    expect(studioScopeAllows('POST', '/auth/logout')).toBe(false);
    expect(studioScopeAllows('POST', '/cabin/studio-token')).toBe(false);
    expect(studioScopeAllows('GET', '/orders')).toBe(false);
    expect(studioScopeAllows('GET', '/wallet')).toBe(false);
    expect(studioScopeAllows('GET', '/cabinet')).toBe(false);
  });

  it('strips the global prefix and query', () => {
    expect(routePath('/api/v1/cabin/designs?x=1', 'api/v1')).toBe('/cabin/designs');
    expect(routePath('/api/v1/auth/me', 'api/v1')).toBe('/auth/me');
    expect(routePath('/health', 'api/v1')).toBe('/health');
  });

  it('reads the scope without trusting it for anything but refusal', () => {
    expect(unverifiedScope(jwt({ sub: 'u', scope: STUDIO_SCOPE }))).toBe(STUDIO_SCOPE);
    expect(unverifiedScope(jwt({ sub: 'u' }))).toBeNull();
    expect(unverifiedScope('garbage')).toBeNull();
  });

  it('filters tokens per route', () => {
    const full = jwt({ sub: 'u' });
    const studio = jwt({ sub: 'u', scope: STUDIO_SCOPE });
    const exchange = jwt({ sub: 'u', scope: STUDIO_EXCHANGE_SCOPE });
    expect(tokenAllowedFor(full, 'GET', '/api/v1/orders')).toBe(true);
    expect(tokenAllowedFor(studio, 'GET', '/api/v1/cabin/designs')).toBe(true);
    expect(tokenAllowedFor(studio, 'GET', '/api/v1/orders')).toBe(false);
    // An exchange token never authenticates, not even studio routes.
    expect(tokenAllowedFor(exchange, 'GET', '/api/v1/cabin/designs')).toBe(false);
  });

  it('accepts each exchange token once', () => {
    const r = new UsedJtiRegistry();
    expect(r.claim('a', 2_000, 1_000)).toBe(true);
    expect(r.claim('a', 2_000, 1_500)).toBe(false);
    // Pruned after expiry (the JWT itself is expired by then anyway).
    expect(r.claim('a', 4_000, 3_000)).toBe(true);
  });
});
