import { JwtService } from '@nestjs/jwt';
import { StudioSessionController } from './studio-session.controller';
import {
  STUDIO_EXCHANGE_SCOPE,
  STUDIO_SCOPE,
  STUDIO_SESSION_TTL_S,
  studioSessionTtlS,
  tokenAllowedFor,
} from './studio-session';
import { SESSION_COOKIES } from '../common/auth/session-cookie';
import { APP_MAX_SESSION_AGE_MS, DAY_MS, WEB_MAX_SESSION_AGE_MS } from '../common/auth/session-policy';
import { getJwtSecret } from '../common/config/jwt.config';

/**
 * Cabin Studio WebView handoff (studio-session.ts): the app's session mints a
 * one-time exchange token, the page trades it for a studio-scoped storefront
 * cookie. Signed with the same secret passport verifies with.
 */
const jwt = new JwtService({ secret: getJwtSecret() });
const nowS = () => Math.floor(Date.now() / 1000);
const USER = { id: 'u1', email: null, role: 'CUSTOMER', isActive: true, tokenVersion: 3 };

function setup(user: Record<string, unknown> = USER) {
  const prisma = { user: { findUnique: jest.fn().mockResolvedValue(user) } };
  return { controller: new StudioSessionController(prisma as any), prisma };
}

/** The customer app's request: its own Bearer session, X-Montra-Client. */
const appReq = (token: string, cookies: Record<string, string> = {}) =>
  ({ headers: { 'x-montra-client': 'customer-app', authorization: `Bearer ${token}` }, cookies }) as any;

/** The WebView's request to POST /auth/exchange. */
const pageReq = () => ({ headers: { origin: 'https://montralift.com', 'x-montra-app': 'client' }, cookies: {} }) as any;

function fakeRes() {
  const cookies: Array<[string, string, Record<string, unknown>]> = [];
  return { cookies, res: { cookie: (name: string, value: string, opts: Record<string, unknown>) => cookies.push([name, value, opts]) } as any };
}

/** An app-class session (login/OTP verify with client=app) whose original login was `ageDays` ago. */
const appSession = (ageDays: number, extra: Record<string, unknown> = {}) =>
  jwt.sign(
    { sub: 'u1', email: null, role: 'CUSTOMER', tokenVersion: 3, oiat: nowS() - Math.round(ageDays * 86400), cls: 'app', ...extra },
    { expiresIn: '30d' },
  );

describe('Cabin Studio session handoff', () => {
  it('an app session older than the 30-day web cap still gets a studio session (app class: 180 days)', async () => {
    const { controller } = setup();
    // 60 days after sign-in: a valid rolling app session (session-policy.ts).
    const { token } = await controller.studioToken('u1', appReq(appSession(60)));
    const exchange: any = jwt.decode(token);
    expect(exchange.scope).toBe(STUDIO_EXCHANGE_SCOPE);
    expect(exchange.pcls).toBe('app');
    expect(typeof exchange.jti).toBe('string');

    const { res, cookies } = fakeRes();
    const out = await controller.exchange({ token }, pageReq(), res);
    expect(out.ok).toBe(true);
    expect(cookies).toHaveLength(1);
    const [name, value, opts] = cookies[0];
    expect(name).toBe(SESSION_COOKIES.client);
    expect(opts.httpOnly).toBe(true);
    const studio: any = jwt.verify(value);
    expect(studio.scope).toBe(STUDIO_SCOPE);
    // A storefront cookie: web class, its own fresh oiat (not the parent's 60 days),
    // so JwtStrategy's web cap never refuses it.
    expect(studio.cls).toBe('web');
    expect(nowS() - studio.oiat).toBeLessThan(5);
    expect(studio.exp - studio.iat).toBe(STUDIO_SESSION_TTL_S);
    expect(studio.tokenVersion).toBe(3);
  });

  it('accepts each exchange token once', async () => {
    const { controller } = setup();
    const { token } = await controller.studioToken('u1', appReq(appSession(1)));
    await controller.exchange({ token }, pageReq(), fakeRes().res);
    await expect(controller.exchange({ token }, pageReq(), fakeRes().res)).rejects.toThrow('Token already used');
  });

  it('never trades a full session token (app or web) for a studio cookie', async () => {
    const { controller } = setup();
    await expect(controller.exchange({ token: appSession(1) }, pageReq(), fakeRes().res)).rejects.toThrow('Invalid token');
    const web = jwt.sign({ sub: 'u1', tokenVersion: 3, oiat: nowS(), cls: 'web' });
    await expect(controller.exchange({ token: web }, pageReq(), fakeRes().res)).rejects.toThrow('Invalid token');
    await expect(controller.exchange({ token: 'garbage' }, pageReq(), fakeRes().res)).rejects.toThrow('Invalid or expired token');
  });

  it('refuses an exchange token whose user signed out everywhere since (tokenVersion)', async () => {
    const { controller, prisma } = setup();
    const { token } = await controller.studioToken('u1', appReq(appSession(1)));
    prisma.user.findUnique.mockResolvedValue({ ...USER, tokenVersion: 4 });
    const { res, cookies } = fakeRes();
    await expect(controller.exchange({ token }, pageReq(), res)).rejects.toThrow();
    expect(cookies).toHaveLength(0);
  });

  it('a studio session never outlives the app session that asked for it', async () => {
    const { controller } = setup();
    // One hour before the 180-day absolute cap.
    const ageDays = (APP_MAX_SESSION_AGE_MS - 60 * 60 * 1000) / DAY_MS;
    const { token } = await controller.studioToken('u1', appReq(appSession(ageDays)));
    const { res, cookies } = fakeRes();
    const out = await controller.exchange({ token }, pageReq(), res);
    expect(out.expiresIn).toBeLessThanOrEqual(3600);
    expect(out.expiresIn).toBeGreaterThan(3500);
    const studio: any = jwt.decode(cookies[0][1]);
    expect(studio.exp - studio.iat).toBe(out.expiresIn);
  });

  it('ignores a stray studio cookie on the app request: the Bearer session is the parent', async () => {
    const { controller } = setup();
    const stray = jwt.sign({ sub: 'u1', tokenVersion: 3, scope: STUDIO_SCOPE, cls: 'web', oiat: nowS() - 20 * 86400 });
    const { token } = await controller.studioToken('u1', appReq(appSession(2), { [SESSION_COOKIES.client]: stray }));
    expect((jwt.decode(token) as any).pcls).toBe('app');
  });
});

describe('studioSessionTtlS (session classes)', () => {
  const now = Date.UTC(2026, 11, 7);
  const oiat = (ageMs: number) => Math.floor((now - ageMs) / 1000);

  it('is the studio TTL for a young parent of either class, and for legacy tokens without oiat', () => {
    expect(studioSessionTtlS({ oiat: oiat(DAY_MS), cls: 'app' }, now)).toBe(STUDIO_SESSION_TTL_S);
    expect(studioSessionTtlS({ oiat: oiat(DAY_MS), cls: 'web' }, now)).toBe(STUDIO_SESSION_TTL_S);
    expect(studioSessionTtlS({}, now)).toBe(STUDIO_SESSION_TTL_S);
    expect(studioSessionTtlS(null, now)).toBe(STUDIO_SESSION_TTL_S);
  });

  it('follows each class cap: app 180 days, web (and unclassed) 30 days', () => {
    expect(studioSessionTtlS({ oiat: oiat(100 * DAY_MS), cls: 'app' }, now)).toBe(STUDIO_SESSION_TTL_S);
    expect(studioSessionTtlS({ oiat: oiat(100 * DAY_MS), cls: 'web' }, now)).toBe(0);
    expect(studioSessionTtlS({ oiat: oiat(WEB_MAX_SESSION_AGE_MS - 1000 * 1000) }, now)).toBe(1000);
    expect(studioSessionTtlS({ oiat: oiat(APP_MAX_SESSION_AGE_MS + 1000), cls: 'app' }, now)).toBe(0);
  });
});

describe('studio session scope (why the storefront must not read a 401 as "signed out")', () => {
  it('authenticates the studio, not the rest of the storefront', () => {
    const studio = jwt.sign({ sub: 'u1', scope: STUDIO_SCOPE, cls: 'web' });
    expect(tokenAllowedFor(studio, 'POST', '/api/v1/cabin/quote')).toBe(true);
    expect(tokenAllowedFor(studio, 'POST', '/api/v1/cabin/designs')).toBe(true);
    expect(tokenAllowedFor(studio, 'GET', '/api/v1/auth/me')).toBe(true);
    // The storefront layout polls these; under a studio session they answer 401.
    expect(tokenAllowedFor(studio, 'GET', '/api/v1/notifications?unreadOnly=true')).toBe(false);
    expect(tokenAllowedFor(studio, 'GET', '/api/v1/me/pending-answers')).toBe(false);
  });
});
