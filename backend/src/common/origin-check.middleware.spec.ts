import { originCheckMiddleware } from './origin-check.middleware';

const ALLOWED = ['https://montralift.com', 'https://admin.montralift.com'];

function run(req: Partial<{ method: string; originalUrl: string; headers: any; cookies: any }>) {
  const next = jest.fn();
  const res: any = { status: jest.fn().mockReturnThis(), json: jest.fn() };
  originCheckMiddleware(ALLOWED)(
    { method: 'POST', originalUrl: '/api/v1/orders', headers: {}, cookies: {}, ...req } as any,
    res,
    next,
  );
  return { next, res };
}

describe('originCheckMiddleware (CSRF defence in depth)', () => {
  const session = { montra_access_token: 'jwt' };

  it('allows a cookie-authenticated write from an allow-listed Origin', () => {
    const { next } = run({ cookies: session, headers: { origin: 'https://montralift.com' } });
    expect(next).toHaveBeenCalled();
  });

  it('rejects a cookie-authenticated write from a same-site but unlisted host', () => {
    const { next, res } = run({
      cookies: { montra_admin_token: 'jwt' },
      headers: { origin: 'https://test-admin.montralift.com' },
    });
    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);
  });

  it('falls back to the Referer origin when Origin is absent', () => {
    expect(
      run({ cookies: session, headers: { referer: 'https://admin.montralift.com/dashboard' } }).next,
    ).toHaveBeenCalled();
    expect(
      run({ cookies: session, headers: { referer: 'https://evil.example/x' } }).res.status,
    ).toHaveBeenCalledWith(403);
  });

  it('rejects a cookie-authenticated write with neither Origin nor Referer', () => {
    expect(run({ cookies: session }).res.status).toHaveBeenCalledWith(403);
  });

  it('ignores safe methods, cookie-less requests and exempt paths', () => {
    expect(run({ method: 'GET', cookies: session }).next).toHaveBeenCalled();
    expect(run({ headers: { authorization: 'Bearer x' } }).next).toHaveBeenCalled();
    expect(run({ cookies: session, originalUrl: '/api/v1/whatsapp/webhook' }).next).toHaveBeenCalled();
    expect(run({ cookies: session, originalUrl: '/api/v1/health/readiness' }).next).toHaveBeenCalled();
  });

  it('lets a mobile app request through when a WebView cookie rides along (Bearer authenticates it)', () => {
    const appHeaders = { 'x-montra-client': 'customer-app', authorization: 'Bearer t' };
    expect(run({ cookies: session, headers: appHeaders, originalUrl: '/api/v1/upload/image' }).next).toHaveBeenCalled();
  });

  it('lets a signed-out app request through too: an app request never authenticates with the cookie', () => {
    // Android shares the WebView cookie jar with native networking: after the
    // Cabin Studio ran, the studio cookie rides along on the sign-in calls,
    // which carry no Bearer and no Origin. extractSession ignores the cookie
    // for any X-Montra-Client app request, so there is nothing to protect.
    const signedOut = { 'x-montra-client': 'customer-app' };
    expect(run({ cookies: session, headers: signedOut, originalUrl: '/api/v1/auth/otp/request' }).next).toHaveBeenCalled();
    // Anything that is not one of the apps' names is still checked.
    expect(run({ cookies: session, headers: { 'x-montra-client': 'evil' } }).res.status).toHaveBeenCalledWith(403);
  });
});
