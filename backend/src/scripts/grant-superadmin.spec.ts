import { setSuperAdmin } from './grant-superadmin';

function prismaWith(user: any) {
  return {
    user: {
      findUnique: jest.fn().mockResolvedValue(user),
      update: jest.fn().mockImplementation(({ data }) => ({ ...user, ...data })),
    },
  } as any;
}

describe('setSuperAdmin', () => {
  it('grants the flag to an admin', async () => {
    const prisma = prismaWith({ id: 'u1', email: 'a@b.com', role: 'ADMIN', isSuperAdmin: false });

    const result = await setSuperAdmin(prisma, 'a@b.com', true);

    expect(result.isSuperAdmin).toBe(true);
    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { isSuperAdmin: true } }),
    );
  });

  it('revokes the flag', async () => {
    const prisma = prismaWith({ id: 'u1', email: 'a@b.com', role: 'ADMIN', isSuperAdmin: true });

    const result = await setSuperAdmin(prisma, 'a@b.com', false);

    expect(result.isSuperAdmin).toBe(false);
  });

  it('refuses a user who is not an admin, rather than quietly creating a second privilege path', async () => {
    const prisma = prismaWith({ id: 'u1', email: 'a@b.com', role: 'TRADER', isSuperAdmin: false });

    await expect(setSuperAdmin(prisma, 'a@b.com', true)).rejects.toThrow(/ADMIN/);
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('refuses an unknown email instead of silently doing nothing', async () => {
    const prisma = prismaWith(null);

    await expect(setSuperAdmin(prisma, 'nobody@b.com', true)).rejects.toThrow(/No user/);
  });
});
