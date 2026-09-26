import { AuthService } from './auth.service';

describe('AuthService.getCurrentUser — superadmin flag', () => {
  it('returns isSuperAdmin so the admin panel can gate its destructive screens', async () => {
    const findUnique = jest.fn().mockResolvedValue({
      id: 'u1',
      name: 'Boss',
      email: 'boss@montralift.com',
      phone: null,
      role: 'ADMIN',
      isActive: true,
      isSuperAdmin: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    const service = new AuthService({ user: { findUnique } } as any, {} as any, {} as any, {} as any);

    const user: any = await service.getCurrentUser('u1');

    expect(user.isSuperAdmin).toBe(true);
    // The flag has to be selected explicitly — Prisma returns only what is asked for.
    expect(findUnique.mock.calls[0][0].select.isSuperAdmin).toBe(true);
  });

  it('never returns the password hash alongside it', async () => {
    const findUnique = jest.fn().mockResolvedValue({ id: 'u1', isSuperAdmin: false });
    const service = new AuthService({ user: { findUnique } } as any, {} as any, {} as any, {} as any);

    await service.getCurrentUser('u1');

    expect(findUnique.mock.calls[0][0].select.password).toBeUndefined();
  });
});
