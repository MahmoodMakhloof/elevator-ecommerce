import { JwtService } from '@nestjs/jwt';
import { of, lastValueFrom } from 'rxjs';
import { SessionRefreshInterceptor } from './session-refresh.interceptor';

const DAY = 24 * 60 * 60;

function run(payload: Record<string, unknown>) {
  const jwt = {
    decode: jest.fn().mockReturnValue(payload),
    sign: jest.fn().mockReturnValue('renewed'),
  } as unknown as JwtService;
  const interceptor = new SessionRefreshInterceptor(jwt);

  const req: any = {
    user: { id: 'u1' },
    headers: {},
    cookies: { montra_access_token: 'old-token' },
  };
  const res: any = {
    headersSent: false,
    getHeader: jest.fn().mockReturnValue(undefined),
    cookie: jest.fn(),
  };
  const ctx: any = {
    getType: () => 'http',
    switchToHttp: () => ({ getRequest: () => req, getResponse: () => res }),
  };
  return { jwt, res, done: lastValueFrom(interceptor.intercept(ctx, { handle: () => of('ok') })) };
}

describe('SessionRefreshInterceptor — absolute session age', () => {
  const now = Math.floor(Date.now() / 1000);
  // Token about to expire, so it is "stale" and would normally be renewed.
  const stale = { sub: 'u1', email: 'a@b.com', role: 'CUSTOMER', tokenVersion: 2, exp: now + 60 };

  it('renews a stale token and carries the original login time through', async () => {
    const oiat = now - 5 * DAY;
    const { jwt, res, done } = run({ ...stale, oiat });
    await done;
    expect(jwt.sign).toHaveBeenCalledWith(expect.objectContaining({ oiat, tokenVersion: 2 }));
    expect(res.cookie).toHaveBeenCalled();
  });

  it('stops renewing once the session is older than 30 days', async () => {
    const { jwt, res, done } = run({ ...stale, oiat: now - 31 * DAY });
    await done;
    expect(jwt.sign).not.toHaveBeenCalled();
    expect(res.cookie).not.toHaveBeenCalled();
  });

  it('treats a legacy token without oiat as starting now', async () => {
    const { jwt, done } = run({ ...stale });
    await done;
    const signed = (jwt.sign as jest.Mock).mock.calls[0][0];
    expect(Math.abs(signed.oiat - now)).toBeLessThanOrEqual(2);
  });
});

describe('SessionRefreshInterceptor — ADMIN sessions are never renewed (SEC-4)', () => {
  const now = Math.floor(Date.now() / 1000);

  it('does not renew a stale ADMIN web token', async () => {
    const { jwt, res, done } = run({ sub: 'u1', email: 'a@b.com', role: 'ADMIN', tokenVersion: 0, exp: now + 60, oiat: now - 3600 });
    await done;
    expect(jwt.sign).not.toHaveBeenCalled();
    expect(res.cookie).not.toHaveBeenCalled();
  });
});

describe('SessionRefreshInterceptor — mobile app tokens', () => {
  const now = Math.floor(Date.now() / 1000);
  const stale = { sub: 'u1', email: null, role: 'CUSTOMER', tokenVersion: 0, exp: now + 60 };

  function runApp(payload: Record<string, unknown>, client = 'customer-app') {
    const jwt = {
      decode: jest.fn().mockReturnValue(payload),
      sign: jest.fn().mockReturnValue('renewed'),
    } as unknown as JwtService;
    const interceptor = new SessionRefreshInterceptor(jwt);
    const req: any = {
      user: { id: 'u1' },
      headers: { authorization: 'Bearer old-token', 'x-montra-client': client },
      cookies: {},
    };
    const res: any = {
      headersSent: false,
      getHeader: jest.fn().mockReturnValue(undefined),
      setHeader: jest.fn(),
      cookie: jest.fn(),
    };
    const ctx: any = {
      getType: () => 'http',
      switchToHttp: () => ({ getRequest: () => req, getResponse: () => res }),
    };
    return { res, done: lastValueFrom(interceptor.intercept(ctx, { handle: () => of('ok') })) };
  }

  it('returns a renewed token in X-Session-Token, never a cookie', async () => {
    const { res, done } = runApp({ ...stale, cls: 'app', oiat: now - 40 * DAY });
    await done;
    expect(res.setHeader).toHaveBeenCalledWith('X-Session-Token', 'renewed');
    expect(res.cookie).not.toHaveBeenCalled();
  });

  it('stops renewing after the app cap', async () => {
    const { res, done } = runApp({ ...stale, oiat: now - 181 * DAY });
    await done;
    expect(res.setHeader).not.toHaveBeenCalled();
  });

  // Security audit 2026-12-07: the renewal window matches JwtStrategy (session-policy.ts).
  it('app sessions: renewed with cls=app for 30 more days (rolling inactivity) up to 180 days', async () => {
    const jwt = { decode: jest.fn().mockReturnValue({ ...stale, exp: now + 10 * DAY, cls: 'app', oiat: now - 100 * DAY }), sign: jest.fn().mockReturnValue('renewed') } as unknown as JwtService;
    const interceptor = new SessionRefreshInterceptor(jwt);
    const res: any = { headersSent: false, getHeader: jest.fn(), setHeader: jest.fn(), cookie: jest.fn() };
    const req: any = { user: { id: 'u1' }, headers: { authorization: 'Bearer t', 'x-montra-client': 'customer-app' }, cookies: {} };
    const ctx: any = { getType: () => 'http', switchToHttp: () => ({ getRequest: () => req, getResponse: () => res }) };
    await lastValueFrom(interceptor.intercept(ctx, { handle: () => of('ok') }));
    expect(jwt.sign).toHaveBeenCalledWith(expect.objectContaining({ cls: 'app', oiat: now - 100 * DAY }), { expiresIn: '30d' });
  });

  it('a web session replayed as Bearer is never renewed into an app session', async () => {
    const { res, done } = runApp({ ...stale, cls: 'web', oiat: now - DAY });
    await done;
    expect(res.setHeader).not.toHaveBeenCalled();
  });

  it('a legacy token (no cls) is upgraded only inside the old 30-day cap', async () => {
    const young = runApp({ ...stale, oiat: now - 10 * DAY });
    await young.done;
    expect(young.res.setHeader).toHaveBeenCalledWith('X-Session-Token', 'renewed');
    const old = runApp({ ...stale, oiat: now - 31 * DAY });
    await old.done;
    expect(old.res.setHeader).not.toHaveBeenCalled();
  });

  it('ignores Bearer callers that are not the mobile apps', async () => {
    const { res, done } = runApp({ ...stale, oiat: now - DAY }, 'some-script');
    await done;
    expect(res.setHeader).not.toHaveBeenCalled();
  });
});
