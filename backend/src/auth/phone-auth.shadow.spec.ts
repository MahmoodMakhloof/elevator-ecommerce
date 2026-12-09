import { createMockPrisma } from '../../test/helpers/prisma.mock';
import { FakeWhatsAppProvider } from '../whatsapp/testing/fake-provider';
import { readWhatsAppEnv } from '../whatsapp/whatsapp.env';
import { PhoneAuthService } from './phone-auth.service';
import { hashOtp } from './phone-otp.util';

/**
 * A «shadow» customer (opened by an admin for someone who wrote or called) is taken over by the
 * first sign-in that proves the number with its code: same account, history intact. Nothing else
 * (an e-mail account, a link attempt) ever merges into it.
 */
describe('shadow customer claims the account by phone code', () => {
  const PHONE = '+201012345678';
  const NOW = new Date('2026-12-10T10:00:00Z');
  let prisma: ReturnType<typeof createMockPrisma>;
  let auth: { sessionFor: jest.Mock };

  const shadow = (over: Record<string, unknown> = {}) => ({
    id: 'u-shadow',
    name: 'عميل مونترا',
    loginPhone: PHONE,
    role: 'CUSTOMER',
    locale: 'ar',
    isActive: true,
    anonymizedAt: null,
    isShadow: true,
    claimedAt: null,
    traderProfile: null,
    ...over,
  });
  const make = () => new PhoneAuthService(prisma as any, auth as any, new FakeWhatsAppProvider(), { ...readWhatsAppEnv({}), enabled: true });
  const otp = () => prisma.phoneOtp.findFirst.mockResolvedValue({ id: 'o1', phone: PHONE, codeHash: hashOtp(PHONE, '123456'), attempts: 0 });

  beforeEach(() => {
    process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-that-is-long-enough-for-jwt-config-0123456789';
    prisma = createMockPrisma(['phoneOtp', 'user', 'traderProfile', 'businessMember']);
    otp();
    prisma.phoneOtp.updateMany.mockResolvedValue({ count: 1 });
    prisma.user.update.mockResolvedValue({});
    auth = { sessionFor: jest.fn((u) => ({ user: { id: u.id, role: u.role }, token: 'jwt' })) };
  });

  it('signs the SAME account in, stamps claimedAt + the verified phone, and creates no user', async () => {
    prisma.user.findUnique.mockResolvedValue(shadow());
    const r: any = await make().verify(PHONE, '123456', undefined, NOW);
    expect(r.user.id).toBe('u-shadow');
    expect(r.isNewUser).toBe(false);
    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(prisma.user.update).toHaveBeenCalledWith({ where: { id: 'u-shadow' }, data: { claimedAt: NOW, loginPhoneVerifiedAt: NOW } });
  });

  it('takes the name the person gives when the account still has the placeholder, never overwrites a real name', async () => {
    prisma.user.findUnique.mockResolvedValue(shadow());
    await make().verify(PHONE, '123456', ' سمير ', NOW);
    expect(prisma.user.update).toHaveBeenCalledWith({ where: { id: 'u-shadow' }, data: { claimedAt: NOW, loginPhoneVerifiedAt: NOW, name: 'سمير' } });
    prisma.user.update.mockClear();
    otp();
    prisma.user.findUnique.mockResolvedValue(shadow({ name: 'أحمد (كما كتبه الأدمن)' }));
    await make().verify(PHONE, '123456', 'سمير', NOW);
    expect(prisma.user.update.mock.calls[0][0].data.name).toBeUndefined();
  });

  it('claims once only, and ordinary accounts are untouched', async () => {
    prisma.user.findUnique.mockResolvedValue(shadow({ claimedAt: new Date('2026-12-05') }));
    await make().verify(PHONE, '123456', undefined, NOW);
    otp();
    prisma.user.findUnique.mockResolvedValue(shadow({ isShadow: false }));
    await make().verify(PHONE, '123456', undefined, NOW);
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('a wrong code claims nothing (the code is what proves the number)', async () => {
    prisma.user.findUnique.mockResolvedValue(shadow());
    await expect(make().verify(PHONE, '000000', undefined, NOW)).rejects.toThrow();
    expect(prisma.user.update).not.toHaveBeenCalled();
  });
});
