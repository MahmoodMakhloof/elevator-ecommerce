import { createMockPrisma } from '../../test/helpers/prisma.mock';
import { FakeWhatsAppProvider } from '../whatsapp/testing/fake-provider';
import { readWhatsAppEnv } from '../whatsapp/whatsapp.env';
import { PhoneAuthService } from './phone-auth.service';
import { hashOtp } from './phone-otp.util';

/**
 * A «light» trader (added by an admin, answers by WhatsApp link) who later signs in with the
 * phone code takes over the SAME account: no second user is created, the profile is stamped
 * `lightClaimedAt`, and the session is that trader's.
 */
describe('light trader claims the account by phone code', () => {
  const PHONE = '+201012345678';
  const NOW = new Date('2026-12-10T10:00:00Z');
  let prisma: ReturnType<typeof createMockPrisma>;
  let auth: { sessionFor: jest.Mock };

  const trader = (over: Record<string, unknown> = {}) => ({
    id: 'u1',
    loginPhone: PHONE,
    role: 'TRADER',
    locale: 'ar',
    isActive: true,
    anonymizedAt: null,
    traderProfile: { id: 't1', isActive: true, companyName: 'Nour', logo: null, isSupplier: true, isCabinManufacturer: false, lightAt: new Date('2026-12-01'), lightClaimedAt: null, ...over },
  });
  const make = () =>
    new PhoneAuthService(prisma as any, auth as any, new FakeWhatsAppProvider(), { ...readWhatsAppEnv({}), enabled: true });

  beforeEach(() => {
    process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-that-is-long-enough-for-jwt-config-0123456789';
    prisma = createMockPrisma(['phoneOtp', 'user', 'traderProfile', 'businessMember']);
    prisma.phoneOtp.findFirst.mockResolvedValue({ id: 'o1', phone: PHONE, codeHash: hashOtp(PHONE, '123456'), attempts: 0 });
    prisma.phoneOtp.updateMany.mockResolvedValue({ count: 1 });
    prisma.traderProfile.update.mockResolvedValue({});
    auth = { sessionFor: jest.fn((u) => ({ user: { id: u.id, role: u.role }, token: 'jwt' })) };
  });

  it('signs the existing light trader in and stamps lightClaimedAt (no new user)', async () => {
    prisma.user.findUnique.mockResolvedValue(trader());
    const r: any = await make().verify(PHONE, '123456', undefined, NOW, undefined, 'business');
    expect(r.user.id).toBe('u1');
    expect(r.business.id).toBe('t1');
    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(prisma.traderProfile.update).toHaveBeenCalledWith({ where: { id: 't1' }, data: { lightClaimedAt: NOW } });
  });

  it('stamps once only and ignores ordinary traders', async () => {
    prisma.user.findUnique.mockResolvedValue(trader({ lightClaimedAt: new Date('2026-12-05') }));
    await make().verify(PHONE, '123456', undefined, NOW, undefined, 'business');
    prisma.user.findUnique.mockResolvedValue(trader({ lightAt: null }));
    prisma.phoneOtp.findFirst.mockResolvedValue({ id: 'o2', phone: PHONE, codeHash: hashOtp(PHONE, '123456'), attempts: 0 });
    await make().verify(PHONE, '123456', undefined, NOW, undefined, 'business');
    expect(prisma.traderProfile.update).not.toHaveBeenCalled();
  });
});
