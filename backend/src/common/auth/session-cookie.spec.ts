import { Request, Response } from 'express';
import {
  clearSessionCookie,
  extractSession,
  isAppBearerRequest,
  isAppClientRequest,
  resolveAudience,
  sessionCookieName,
  sessionTtlMs,
  sessionTtlMsForToken,
  setSessionCookie,
} from './session-cookie';

const req = (init: {
  headers?: Record<string, string>;
  cookies?: Record<string, string>;
}) =>
  ({
    headers: init.headers ?? {},
    cookies: init.cookies ?? {},
  }) as unknown as Request;

describe('resolveAudience', () => {
  it('trusts an explicit X-Montra-App header', () => {
    expect(resolveAudience(req({ headers: { 'x-montra-app': 'admin' } }))).toBe(
      'admin',
    );
    expect(resolveAudience(req({ headers: { 'x-montra-app': 'TRADER' } }))).toBe(
      'trader',
    );
  });

  it('ignores an unknown header value', () => {
    expect(
      resolveAudience(req({ headers: { 'x-montra-app': 'wat' } })),
    ).toBe('client');
  });

  it('falls back to the Origin sub-domain', () => {
    expect(
      resolveAudience(req({ headers: { origin: 'https://admin.montralift.com' } })),
    ).toBe('admin');
    expect(
      resolveAudience(req({ headers: { origin: 'https://trader.montralift.com' } })),
    ).toBe('trader');
    expect(
      resolveAudience(req({ headers: { origin: 'https://montralift.com' } })),
    ).toBe('client');
  });

  it('recognises the staging sub-domains', () => {
    expect(
      resolveAudience(
        req({ headers: { origin: 'https://test-admin.montralift.com' } }),
      ),
    ).toBe('admin');
    expect(
      resolveAudience(
        req({ headers: { origin: 'https://test-trader.montralift.com' } }),
      ),
    ).toBe('trader');
  });

  it('uses the Referer when there is no Origin', () => {
    expect(
      resolveAudience(
        req({ headers: { referer: 'https://admin.montralift.com/products' } }),
      ),
    ).toBe('admin');
  });

  it('does not mistake the storefront for a dashboard', () => {
    // "administration" is not "admin".
    expect(
      resolveAudience(
        req({ headers: { origin: 'https://administration.example.com' } }),
      ),
    ).toBe('client');
  });

  it('defaults to the storefront for non-browser callers', () => {
    expect(resolveAudience(req({}))).toBe('client');
  });
});

describe('extractSession', () => {
  const headers = { origin: 'https://admin.montralift.com' };

  it("prefers this app's own cookie", () => {
    const session = extractSession(
      req({
        headers,
        cookies: {
          montra_admin_token: 'mine',
          montra_access_token: 'someone-elses',
        },
      }),
    );
    expect(session).toEqual({ token: 'mine', cookieName: 'montra_admin_token' });
  });

  // montra_access_token is the storefront's LIVE cookie, not just a legacy
  // name. A dashboard falling back to it ran on the customer's token (403s),
  // and every pre-split session has long since expired or been migrated.
  it("a dashboard never reads the storefront's session cookie", () => {
    const session = extractSession(
      req({ headers, cookies: { montra_access_token: 'customer' } }),
    );
    expect(session).toBeNull();
  });

  it('the storefront still reads its own cookie', () => {
    const session = extractSession(
      req({
        headers: { 'x-montra-app': 'client' },
        cookies: { montra_access_token: 'customer' },
      }),
    );
    expect(session).toEqual({ token: 'customer', cookieName: 'montra_access_token' });
  });

  it('falls back to the Authorization header', () => {
    const session = extractSession(
      req({ headers: { ...headers, authorization: 'Bearer abc' } }),
    );
    expect(session).toEqual({ token: 'abc', cookieName: null });
  });

  it('returns null when there is nothing to read', () => {
    expect(extractSession(req({ headers }))).toBeNull();
  });

  // Android shares the WebView cookie jar (Cabin Studio) with native networking.
  it("a mobile app's Bearer token wins over a stray storefront cookie", () => {
    const session = extractSession(
      req({
        headers: { 'x-montra-client': 'customer-app', authorization: 'Bearer app-token' },
        cookies: { montra_access_token: 'studio-scoped' },
      }),
    );
    expect(session).toEqual({ token: 'app-token', cookieName: null });
  });

  it('a browser still uses its cookie even if it sends a Bearer header', () => {
    const session = extractSession(
      req({
        headers: { 'x-montra-app': 'client', authorization: 'Bearer other' },
        cookies: { montra_access_token: 'customer' },
      }),
    );
    expect(session).toEqual({ token: 'customer', cookieName: 'montra_access_token' });
  });

  it('a signed-out app request is anonymous, never the stray studio cookie', () => {
    expect(
      extractSession(
        req({
          headers: { 'x-montra-client': 'customer-app' },
          cookies: { montra_access_token: 'studio-scoped' },
        }),
      ),
    ).toBeNull();
    expect(isAppClientRequest(req({ headers: { 'x-montra-client': 'business-app' } }))).toBe(true);
    expect(isAppClientRequest(req({ headers: { 'x-montra-client': 'Customer App' } }))).toBe(false);
    expect(isAppClientRequest(req({ headers: {} }))).toBe(false);
  });

  it('isAppBearerRequest needs both the app header and a Bearer token', () => {
    expect(isAppBearerRequest(req({ headers: { 'x-montra-client': 'business-app', authorization: 'Bearer t' } }))).toBe(true);
    expect(isAppBearerRequest(req({ headers: { 'x-montra-client': 'business-app' } }))).toBe(false);
    expect(isAppBearerRequest(req({ headers: { 'x-montra-client': 'evil', authorization: 'Bearer t' } }))).toBe(false);
  });
});

describe('sessionCookieName', () => {
  it('gives each dashboard its own cookie', () => {
    const names = (['admin', 'trader', 'client'] as const).map((app) =>
      sessionCookieName(req({ headers: { 'x-montra-app': app } })),
    );
    expect(new Set(names).size).toBe(3);
  });
});

describe('sessionTtlMs', () => {
  it('parses the units JWT_EXPIRE uses', () => {
    expect(sessionTtlMs('30d')).toBe(30 * 24 * 60 * 60 * 1000);
    expect(sessionTtlMs('12h')).toBe(12 * 60 * 60 * 1000);
    expect(sessionTtlMs('90m')).toBe(90 * 60 * 1000);
    expect(sessionTtlMs('45s')).toBe(45 * 1000);
  });

  it('treats a bare number as seconds, like jsonwebtoken does', () => {
    expect(sessionTtlMs('3600')).toBe(3600 * 1000);
  });

  it('falls back to the default rather than issuing a nonsense lifetime', () => {
    expect(sessionTtlMs('not-a-duration')).toBe(30 * 24 * 60 * 60 * 1000);
    expect(sessionTtlMs('')).toBe(30 * 24 * 60 * 60 * 1000);
  });
});

describe('clearSessionCookie', () => {
  const res = () => ({ clearCookie: jest.fn() }) as unknown as Response & {
    clearCookie: jest.Mock;
  };

  // Signing out of the admin panel used to clear montra_access_token too, which
  // signed the customer out of the storefront in the same browser.
  it.each(['admin', 'trader'])('logging out of %s clears only that app\'s cookie', (app) => {
    const r = res();
    clearSessionCookie(req({ headers: { 'x-montra-app': app } }), r);
    const cleared = r.clearCookie.mock.calls.map(([name]) => name);
    expect(cleared).toEqual([`montra_${app}_token`]);
    expect(cleared).not.toContain('montra_access_token');
  });

  it('logging out of the storefront clears the storefront cookie', () => {
    const r = res();
    clearSessionCookie(req({ headers: { 'x-montra-app': 'client' } }), r);
    expect(r.clearCookie.mock.calls.map(([name]) => name)).toEqual([
      'montra_access_token',
    ]);
  });
});

describe('ADMIN session lifetime (SEC-4)', () => {
  const HOUR = 60 * 60 * 1000;
  const tokenFor = (role: string) => {
    const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
    return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: 'u1', role })}.sig`;
  };

  it('caps the cookie of an ADMIN token at 12 hours', () => {
    expect(sessionTtlMsForToken(tokenFor('ADMIN'))).toBe(12 * HOUR);
  });

  it('leaves every other role on the configured 30-day lifetime', () => {
    for (const role of ['CUSTOMER', 'TRADER', 'CABIN_MANUFACTURER', 'FINANCE']) {
      expect(sessionTtlMsForToken(tokenFor(role))).toBe(30 * 24 * HOUR);
    }
  });

  it('never lengthens a shorter configured lifetime', () => {
    expect(sessionTtlMsForToken(tokenFor('ADMIN'))).toBeLessThanOrEqual(sessionTtlMs());
  });

  it('falls back to the default for something that is not a JWT', () => {
    expect(sessionTtlMsForToken('garbage')).toBe(sessionTtlMs());
  });

  it('setSessionCookie sets maxAge to 12h for an admin token', () => {
    const res = { cookie: jest.fn() } as unknown as Response & { cookie: jest.Mock };
    setSessionCookie(req({ headers: { 'x-montra-app': 'admin' } }), res, tokenFor('ADMIN'));
    expect(res.cookie.mock.calls[0][2].maxAge).toBe(12 * HOUR);
    const res2 = { cookie: jest.fn() } as unknown as Response & { cookie: jest.Mock };
    setSessionCookie(req({ headers: { 'x-montra-app': 'client' } }), res2, tokenFor('CUSTOMER'));
    expect(res2.cookie.mock.calls[0][2].maxAge).toBe(30 * 24 * HOUR);
  });
});
