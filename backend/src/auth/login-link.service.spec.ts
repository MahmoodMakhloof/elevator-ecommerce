import { createHash } from 'crypto';
import { createMockPrisma } from '../../test/helpers/prisma.mock';
import { LOGIN_LINK_TTL_MS, LoginLinkService } from './login-link.service';

describe('LoginLinkService', () => {
  const NOW = new Date('2026-12-21T10:00:00Z');
  let prisma: ReturnType<typeof createMockPrisma>;
  let phoneAuth: { sessionForProvenNumber: jest.Mock };
  let service: LoginLinkService;
  beforeEach(() => {
    prisma = createMockPrisma(['user', 'loginLink']);
    prisma.user.findUnique.mockResolvedValue({ role: 'CUSTOMER', isActive: true, anonymizedAt: null });
    prisma.loginLink.count.mockResolvedValue(0);
    phoneAuth = { sessionForProvenNumber: jest.fn(async () => ({ token: 'jwt', user: { id: 'u1' } })) };
    service = new LoginLinkService(prisma as any, phoneAuth as any);
  });

  it('stores only the hash, in the fragment of our own site', async () => {
    const { url } = await service.create('u1', '/orders', NOW);
    const token = url.split('#')[1];
    expect(url).toMatch(/^https?:\/\/[^/]+\/enter#[A-Za-z0-9_-]{43}$/);
    const { data } = prisma.loginLink.create.mock.calls[0][0];
    expect(data).toEqual({ userId: 'u1', path: '/orders', tokenHash: createHash('sha256').update(token).digest('hex'), expiresAt: new Date(NOW.getTime() + LOGIN_LINK_TTL_MS) });
  });

  it('never opens another site, staff or a disabled account, and is capped per hour', async () => {
    await service.create('u1', '//evil.com', NOW);
    expect(prisma.loginLink.create.mock.calls[0][0].data.path).toBe('/profile');
    for (const u of [{ role: 'ADMIN', isActive: true }, { role: 'CUSTOMER', isActive: false }, null]) {
      prisma.user.findUnique.mockResolvedValueOnce(u);
      await expect(service.create('u1', '/orders', NOW)).rejects.toMatchObject({ status: 401 });
    }
    prisma.loginLink.count.mockResolvedValue(5);
    await expect(service.create('u1', '/orders', NOW)).rejects.toMatchObject({ status: 429 });
  });

  it('signs in once; a used, expired or malformed link does nothing', async () => {
    const token = 'a'.repeat(43);
    prisma.loginLink.updateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
    prisma.loginLink.findUnique.mockResolvedValue({ userId: 'u1', path: '/orders' });
    await expect(service.consume(token, NOW)).resolves.toMatchObject({ path: '/orders', session: { token: 'jwt' } });
    expect(prisma.loginLink.updateMany.mock.calls[0][0].where).toMatchObject({ usedAt: null, expiresAt: { gt: NOW } });
    await expect(service.consume(token, NOW)).rejects.toMatchObject({ status: 401 });
    await expect(service.consume('short', NOW)).rejects.toMatchObject({ status: 401 });
    await expect(service.consume({ not: '' } as any, NOW)).rejects.toMatchObject({ status: 401 });
    expect(phoneAuth.sessionForProvenNumber).toHaveBeenCalledTimes(1);
  });
});
