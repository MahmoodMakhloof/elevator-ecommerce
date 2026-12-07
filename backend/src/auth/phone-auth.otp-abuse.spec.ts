import { HttpException } from '@nestjs/common';
import { createMockPrisma } from '../../test/helpers/prisma.mock';
import { FakeWhatsAppProvider } from '../whatsapp/testing/fake-provider';
import { readWhatsAppEnv } from '../whatsapp/whatsapp.env';
import { PhoneAuthService } from './phone-auth.service';

/**
 * Security audit 2026-12-07 (MAJOR 1): OTP abuse must not be able to disable
 * phone sign-in for everyone. Only delivered codes count toward the global and
 * country caps, known numbers are exempt from them, a per-IP daily cap stops a
 * script cycling numbers, and unsupported destination countries are refused.
 */
describe('PhoneAuthService — OTP abuse caps', () => {
  const PHONE = '+201012345678';
  const IP = '203.0.113.9';
  const NOW = new Date('2026-12-07T10:00:00Z');
  const ENV_KEYS = ['OTP_MAX_GLOBAL_PER_DAY', 'OTP_MAX_PER_IP_PER_DAY', 'OTP_MAX_PER_COUNTRY_PER_DAY', 'OTP_ALLOWED_COUNTRIES', 'OTP_COUNTRY_CAPS', 'REVIEW_LOGIN_PHONES', 'REVIEW_LOGIN_CODE'];
  const saved: Record<string, string | undefined> = {};
  let prisma: ReturnType<typeof createMockPrisma>;
  let provider: FakeWhatsAppProvider;

  const make = () =>
    new PhoneAuthService(prisma as any, { sessionFor: jest.fn() } as any, provider, { ...readWhatsAppEnv({}), enabled: true });

  /** count() answers by which cap is being counted. */
  const counts = (c: { phone?: number; ip?: number; country?: number; global?: number }) =>
    prisma.phoneOtp.count.mockImplementation(async ({ where }: any) => {
      if (where.phone) return c.phone ?? 0;
      if (where.requestIp) return c.ip ?? 0;
      if (where.country) return c.country ?? 0;
      return c.global ?? 0;
    });

  const code = async (p: Promise<unknown>) => {
    try {
      await p;
    } catch (e) {
      return (e as HttpException).getResponse?.() as any;
    }
    return null;
  };

  beforeEach(() => {
    for (const k of ENV_KEYS) {
      saved[k] = process.env[k];
      delete process.env[k];
    }
    prisma = createMockPrisma(['phoneOtp', 'user']);
    provider = new FakeWhatsAppProvider();
    prisma.phoneOtp.findMany.mockResolvedValue([]);
    prisma.phoneOtp.create.mockResolvedValue({ id: 'otp1' });
    prisma.phoneOtp.update.mockResolvedValue({});
    prisma.user.findUnique.mockResolvedValue(null);
  });
  afterEach(() => {
    for (const k of ENV_KEYS) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  });

  it('records the IP and country, and marks the code delivered once WhatsApp accepted it', async () => {
    counts({});
    await make().requestCode(PHONE, NOW, 'ar', 'whatsapp', IP);
    const data = prisma.phoneOtp.create.mock.calls[0][0].data;
    expect(data.requestIp).toBe(IP);
    expect(data.country).toBe('EG');
    expect(prisma.phoneOtp.update).toHaveBeenCalledWith({ where: { id: 'otp1' }, data: { deliveredAt: expect.any(Date) } });
  });

  it('a failed send is never marked delivered and its code is expired', async () => {
    counts({});
    provider.failSendText = new Error('meta down');
    await expect(make().requestCode(PHONE, NOW, 'ar', 'whatsapp', IP)).rejects.toBeInstanceOf(Error);
    expect(prisma.phoneOtp.update).toHaveBeenCalledWith({ where: { id: 'otp1' }, data: { expiresAt: NOW } });
    expect(prisma.phoneOtp.update.mock.calls.some((c: any[]) => c[0].data.deliveredAt)).toBe(false);
  });

  it('the global and country caps count only DELIVERED codes', async () => {
    counts({});
    await make().requestCode(PHONE, NOW, 'ar', 'whatsapp', IP);
    const wheres = prisma.phoneOtp.count.mock.calls.map((c: any[]) => c[0].where);
    const global = wheres.find((w: any) => !w.phone && !w.requestIp && !w.country);
    const country = wheres.find((w: any) => w.country);
    expect(global.deliveredAt.not).toBeNull();
    expect(country).toMatchObject({ country: 'EG' });
    expect(country.deliveredAt.not).toBeNull();
  });

  it('a new number is stopped by the global cap (429 OTP_GLOBAL_DAILY_CAP)', async () => {
    process.env.OTP_MAX_GLOBAL_PER_DAY = '100';
    counts({ global: 100 });
    const res = await code(make().requestCode(PHONE, NOW, 'en', 'whatsapp', IP));
    expect(res.code).toBe('OTP_GLOBAL_DAILY_CAP');
    expect(prisma.phoneOtp.create).not.toHaveBeenCalled();
  });

  it('a number already linked to an account is exempt from the global and country caps', async () => {
    process.env.OTP_MAX_GLOBAL_PER_DAY = '100';
    process.env.OTP_MAX_PER_COUNTRY_PER_DAY = '10';
    counts({ global: 100, country: 10 });
    prisma.user.findUnique.mockResolvedValue({ id: 'u1' });
    await expect(make().requestCode(PHONE, NOW, 'en', 'whatsapp', IP)).resolves.toMatchObject({ sent: true });
  });

  it('per-IP daily cap (default 30) applies to every number', async () => {
    counts({ ip: 30 });
    prisma.user.findUnique.mockResolvedValue({ id: 'u1' });
    const res = await code(make().requestCode(PHONE, NOW, 'en', 'whatsapp', IP));
    expect(res.code).toBe('OTP_IP_DAILY_CAP');
    expect(res.message).toMatch(/connection/);
  });

  it('per-IP cap is env-configurable', async () => {
    process.env.OTP_MAX_PER_IP_PER_DAY = '3';
    counts({ ip: 3 });
    expect((await code(make().requestCode(PHONE, NOW, 'en', 'whatsapp', IP))).code).toBe('OTP_IP_DAILY_CAP');
  });

  it('per-country daily cap stops new numbers of that country', async () => {
    process.env.OTP_COUNTRY_CAPS = 'EG:50';
    counts({ country: 50 });
    expect((await code(make().requestCode(PHONE, NOW, 'en', 'whatsapp', IP))).code).toBe('OTP_COUNTRY_DAILY_CAP');
  });

  it('refuses a destination country the platform does not serve, with a localized message', async () => {
    counts({});
    const res = await code(make().requestCode('+14155550100', NOW, 'ar', 'whatsapp', IP));
    expect(res.code).toBe('OTP_COUNTRY_NOT_SUPPORTED');
    expect(res.message).toMatch(/الدولة/);
    expect(prisma.phoneOtp.create).not.toHaveBeenCalled();
    expect(provider.calls).toHaveLength(0);
  });

  it('OTP_ALLOWED_COUNTRIES narrows the allow-list', async () => {
    process.env.OTP_ALLOWED_COUNTRIES = 'SA';
    counts({});
    expect((await code(make().requestCode(PHONE, NOW, 'en', 'whatsapp', IP))).code).toBe('OTP_COUNTRY_NOT_SUPPORTED');
  });

  describe('store review numbers (REVIEW_LOGIN_PHONES)', () => {
    const reviewSetup = () => {
      process.env.REVIEW_LOGIN_PHONES = PHONE;
      process.env.REVIEW_LOGIN_CODE = '123456';
      counts({});
    };

    it('a review number with no account (or a plain customer) gets the fixed code, nothing is sent', async () => {
      reviewSetup();
      prisma.user.findUnique.mockResolvedValue(null);
      await make().requestCode(PHONE, NOW, 'en', 'whatsapp', IP);
      expect(provider.calls).toHaveLength(0);
    });

    it.each([
      [{ id: 'a1', role: 'ADMIN', isSuperAdmin: false, traderProfile: null }],
      [{ id: 't1', role: 'TRADER', isSuperAdmin: false, traderProfile: { id: 'tp' } }],
      [{ id: 's1', role: 'CUSTOMER', isSuperAdmin: true, traderProfile: null }],
    ])('a review number owned by a privileged account never gets the fixed code', async (owner) => {
      reviewSetup();
      prisma.user.findUnique.mockResolvedValue(owner);
      await make().requestCode(PHONE, NOW, 'en', 'whatsapp', IP);
      // A real code was sent, so the known fixed code does not open the account.
      expect(provider.calls).toHaveLength(1);
    });
  });
});
