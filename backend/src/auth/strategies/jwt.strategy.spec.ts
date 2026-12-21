import { JwtStrategy } from './jwt.strategy';
import { PrismaService } from '../../prisma/prisma.service';

function prismaReturning(user: unknown): PrismaService {
  return { user: { findUnique: jest.fn().mockResolvedValue(user) } } as unknown as PrismaService;
}

const baseUser = {
  id: 'u1',
  email: 'boss@montralift.com',
  role: 'ADMIN',
  isActive: true,
  tokenVersion: 0,
  traderProfile: null,
};

describe('JwtStrategy — superadmin flag', () => {
  it('surfaces isSuperAdmin on the request user so SuperAdminGuard can read it', async () => {
    const strategy = new JwtStrategy(prismaReturning({ ...baseUser, isSuperAdmin: true }));

    const result = await strategy.validate({ sub: 'u1', tokenVersion: 0 });

    expect(result.isSuperAdmin).toBe(true);
  });

  it('surfaces isSuperAdmin: false for an ordinary admin rather than leaving it undefined', async () => {
    const strategy = new JwtStrategy(prismaReturning({ ...baseUser, isSuperAdmin: false }));

    const result = await strategy.validate({ sub: 'u1', tokenVersion: 0 });

    expect(result.isSuperAdmin).toBe(false);
  });

  it('reads the flag from the database, not from the token — revocation takes effect at once', async () => {
    // Token was minted while the user was a superadmin; the database says otherwise now.
    const strategy = new JwtStrategy(prismaReturning({ ...baseUser, isSuperAdmin: false }));

    const result = await strategy.validate({ sub: 'u1', tokenVersion: 0, isSuperAdmin: true });

    expect(result.isSuperAdmin).toBe(false);
  });
});

describe('JwtStrategy — deactivated trader profiles', () => {
  it.each(['TRADER', 'CABIN_MANUFACTURER'])(
    'rejects a %s whose traderProfile is inactive even though the user row is active',
    async (role) => {
      const strategy = new JwtStrategy(
        prismaReturning({ ...baseUser, role, traderProfile: { id: 't1', isActive: false } }),
      );
      await expect(strategy.validate({ sub: 'u1', tokenVersion: 0 })).rejects.toThrow(
        'Account deactivated',
      );
    },
  );

  it('accepts an active trader profile', async () => {
    const strategy = new JwtStrategy(
      prismaReturning({ ...baseUser, role: 'TRADER', traderProfile: { id: 't1', isActive: true } }),
    );
    const result = await strategy.validate({ sub: 'u1', tokenVersion: 0 });
    expect(result.traderProfile).toEqual({ id: 't1', isActive: true });
  });
});

describe('JwtStrategy — absolute session age', () => {
  const nowSec = () => Math.floor(Date.now() / 1000);
  const DAY = 24 * 60 * 60;

  it('rejects a session whose original login is more than 30 days old, even if the token has not expired', async () => {
    // The refresh interceptor stops renewing at 30 days, but its last renewal
    // is a fresh 30-day token — without this check a session lived ~60 days.
    const strategy = new JwtStrategy(prismaReturning({ ...baseUser, role: 'CUSTOMER' }));
    await expect(strategy.validate({ sub: 'u1', tokenVersion: 0, oiat: nowSec() - 31 * DAY })).rejects.toThrow();
  });

  it('accepts a session inside the 30-day window', async () => {
    const strategy = new JwtStrategy(prismaReturning({ ...baseUser, role: 'CUSTOMER' }));
    await expect(strategy.validate({ sub: 'u1', tokenVersion: 0, oiat: nowSec() - 29 * DAY })).resolves.toBeDefined();
  });

  it('app sessions (cls=app) live up to 180 days from the original login, then stop (security audit 2026-12-07)', async () => {
    const strategy = new JwtStrategy(prismaReturning({ ...baseUser, role: 'CUSTOMER' }));
    await expect(strategy.validate({ sub: 'u1', tokenVersion: 0, cls: 'app', oiat: nowSec() - 100 * DAY })).resolves.toBeDefined();
    await expect(strategy.validate({ sub: 'u1', tokenVersion: 0, cls: 'app', oiat: nowSec() - 181 * DAY })).rejects.toThrow();
  });

  it('web sessions keep the 30-day cap even if they claim nothing', async () => {
    const strategy = new JwtStrategy(prismaReturning({ ...baseUser, role: 'CUSTOMER' }));
    await expect(strategy.validate({ sub: 'u1', tokenVersion: 0, cls: 'web', oiat: nowSec() - 31 * DAY })).rejects.toThrow();
  });

  it('accepts a legacy token minted before oiat existed (its own exp still bounds it)', async () => {
    const strategy = new JwtStrategy(prismaReturning({ ...baseUser, role: 'CUSTOMER' }));
    await expect(strategy.validate({ sub: 'u1', tokenVersion: 0 })).resolves.toBeDefined();
  });
});

describe('JwtStrategy — ADMIN absolute session cap (SEC-4)', () => {
  const nowSec = () => Math.floor(Date.now() / 1000);
  const HOUR = 60 * 60;

  it('rejects an ADMIN session older than 12 hours', async () => {
    const strategy = new JwtStrategy(prismaReturning({ ...baseUser, role: 'ADMIN' }));
    await expect(
      strategy.validate({ sub: 'u1', tokenVersion: 0, role: 'ADMIN', oiat: nowSec() - 13 * HOUR }),
    ).rejects.toThrow('Session expired');
  });

  it('accepts an ADMIN session inside 12 hours', async () => {
    const strategy = new JwtStrategy(prismaReturning({ ...baseUser, role: 'ADMIN' }));
    await expect(
      strategy.validate({ sub: 'u1', tokenVersion: 0, role: 'ADMIN', oiat: nowSec() - 11 * HOUR }),
    ).resolves.toBeTruthy();
  });

  it('applies the cap from the database role even if the token carries another role', async () => {
    const strategy = new JwtStrategy(prismaReturning({ ...baseUser, role: 'ADMIN' }));
    await expect(
      strategy.validate({ sub: 'u1', tokenVersion: 0, role: 'CUSTOMER', oiat: nowSec() - 2 * 24 * HOUR }),
    ).rejects.toThrow('Session expired');
  });

  it('does not shorten a CUSTOMER session', async () => {
    const strategy = new JwtStrategy(prismaReturning({ ...baseUser, role: 'CUSTOMER' }));
    await expect(
      strategy.validate({ sub: 'u1', tokenVersion: 0, role: 'CUSTOMER', oiat: nowSec() - 20 * 24 * HOUR }),
    ).resolves.toBeTruthy();
  });
});

describe('JwtStrategy — an admin working as a customer (act-as)', () => {
  const admin = { id: 'a1', name: 'Boss', role: 'ADMIN', isActive: true, tokenVersion: 4 };
  const customer = { ...baseUser, id: 'c1', role: 'CUSTOMER' };
  const now = () => Math.floor(Date.now() / 1000);
  const claims = (o: object = {}) => ({ sub: 'c1', tokenVersion: 0, scope: 'act', act: 'a1', actTv: 4, oiat: now(), iat: now(), exp: now() + 7200, ...o });
  const strategy = (c: any, a: any) => new JwtStrategy({ user: { findUnique: jest.fn(async ({ where }: any) => (where.id === 'a1' ? a : c)) } } as unknown as PrismaService);

  it('is the customer, and says which admin is behind it', async () => {
    const r: any = await strategy(customer, admin).validate(claims());
    expect(r).toMatchObject({ id: 'c1', role: 'CUSTOMER', actingAdmin: { id: 'a1', name: 'Boss' } });
  });

  it.each([
    ['the admin was demoted', customer, { ...admin, role: 'CUSTOMER' }, {}],
    ['the admin was disabled', customer, { ...admin, isActive: false }, {}],
    ['the admin signed out everywhere', customer, { ...admin, tokenVersion: 5 }, {}],
    ['the admin is gone', customer, null, {}],
    ['two hours have passed', customer, admin, { oiat: now() - 7300 }],
    ['the account became staff', { ...customer, role: 'FINANCE' }, admin, {}],
    ['the scope is missing', customer, admin, { scope: undefined }],
  ])('ends when %s', async (_why, c, a, o) => {
    await expect(strategy(c, a).validate(claims(o))).rejects.toMatchObject({ status: 401 });
  });
});
