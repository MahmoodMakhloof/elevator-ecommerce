import { createMockPrisma } from '../../test/helpers/prisma.mock';
import { FakeWhatsAppProvider } from '../whatsapp/testing/fake-provider';
import { readWhatsAppEnv } from '../whatsapp/whatsapp.env';
import { PhoneAuthService } from './phone-auth.service';
import { hashOtp } from './phone-otp.util';
import { isDeclaredRole } from './declared-role';

/** User.declaredRole: TECHNICIAN | COMPANY | OWNER, said at sign-up, unverified. */
describe('declared role at phone sign-up', () => {
  const PHONE = '+201012345678';
  const NOW = new Date('2026-12-01T10:00:00Z');
  let prisma: ReturnType<typeof createMockPrisma>;
  const make = () =>
    new PhoneAuthService(prisma as any, { sessionFor: jest.fn((u: any) => ({ user: { id: u.id }, token: 'jwt' })) } as any, new FakeWhatsAppProvider(), {
      ...readWhatsAppEnv({}),
      enabled: true,
    });

  beforeEach(() => {
    prisma = createMockPrisma(['phoneOtp', 'user']);
    prisma.phoneOtp.findFirst.mockResolvedValue({ id: 'o1', phone: PHONE, codeHash: hashOtp(PHONE, '123456'), attempts: 0 });
    prisma.phoneOtp.updateMany.mockResolvedValue({ count: 1 });
    prisma.user.findUnique.mockResolvedValue(null);
    prisma.user.create.mockImplementation(({ data }: any) => Promise.resolve({ id: 'u1', isActive: true, anonymizedAt: null, traderProfile: null, ...data }));
  });

  it('stores the declared role on a new account', async () => {
    await make().verify(PHONE, '123456', 'أحمد', NOW, 'ar', 'customer', 'TECHNICIAN');
    expect(prisma.user.create.mock.calls[0][0].data.declaredRole).toBe('TECHNICIAN');
  });

  it('ignores anything that is not a declared role', async () => {
    await make().verify(PHONE, '123456', 'أحمد', NOW, 'ar', 'customer', 'ADMIN' as any);
    expect(prisma.user.create.mock.calls[0][0].data.declaredRole).toBeUndefined();
  });

  it('never changes an existing account', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'u1', role: 'CUSTOMER', isActive: true, anonymizedAt: null, traderProfile: null });
    await make().verify(PHONE, '123456', undefined, NOW, 'ar', 'customer', 'OWNER');
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('knows the three roles', () => {
    expect(['TECHNICIAN', 'COMPANY', 'OWNER'].every(isDeclaredRole)).toBe(true);
    expect(isDeclaredRole('TRADER')).toBe(false);
  });
});
