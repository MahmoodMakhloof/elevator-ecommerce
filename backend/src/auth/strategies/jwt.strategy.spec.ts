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
