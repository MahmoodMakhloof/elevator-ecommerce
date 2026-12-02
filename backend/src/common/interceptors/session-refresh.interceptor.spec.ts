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
    const { res, done } = runApp({ ...stale, oiat: now - 40 * DAY });
    await done;
    expect(res.setHeader).toHaveBeenCalledWith('X-Session-Token', 'renewed');
    expect(res.cookie).not.toHaveBeenCalled();
  });

  it('stops renewing after the app cap', async () => {
    const { res, done } = runApp({ ...stale, oiat: now - 181 * DAY });
    await done;
    expect(res.setHeader).not.toHaveBeenCalled();
  });

  it('ignores Bearer callers that are not the mobile apps', async () => {
    const { res, done } = runApp({ ...stale, oiat: now - DAY }, 'some-script');
    await done;
    expect(res.setHeader).not.toHaveBeenCalled();
  });
});
