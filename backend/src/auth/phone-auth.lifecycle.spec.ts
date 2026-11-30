import {
  ConflictException,
  ForbiddenException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { createMockPrisma } from '../../test/helpers/prisma.mock';
import { FakeWhatsAppProvider } from '../whatsapp/testing/fake-provider';
import { readWhatsAppEnv } from '../whatsapp/whatsapp.env';
import { PhoneAuthService } from './phone-auth.service';
import { OTP_MAX_ATTEMPTS, OTP_RESEND_MS, OTP_TTL_MS, generateOtp, hashOtp, otpMatches } from './phone-otp.util';

/**
 * Complements phone-auth.service.spec.ts: code expiry, the attempt slot, the
 * business audience, linking a phone to an existing account, disabled
 * accounts, the development fallback and the sign-up race.
 */
describe('PhoneAuthService lifecycle', () => {
  const PHONE = '+201012345678';
  const NOW = new Date('2026-12-01T10:00:00Z');
  let prisma: ReturnType<typeof createMockPrisma>;
  let provider: FakeWhatsAppProvider;
  let auth: { sessionFor: jest.Mock };
  const make = (enabled = true) =>
    new PhoneAuthService(prisma as any, auth as any, provider, { ...readWhatsAppEnv({}), enabled });

  const user = (over: Record<string, unknown> = {}) => ({
    id: 'u1',
    loginPhone: PHONE,
    role: 'CUSTOMER',
    isActive: true,
    anonymizedAt: null,
    traderProfile: null,
    ...over,
  });
  const otp = (over: Record<string, unknown> = {}) => ({ id: 'o1', phone: PHONE, codeHash: hashOtp(PHONE, '123456'), attempts: 0, ...over });

  beforeEach(() => {
    prisma = createMockPrisma(['phoneOtp', 'user']);
    provider = new FakeWhatsAppProvider();
    auth = { sessionFor: jest.fn((u) => ({ user: { id: u.id, role: u.role }, token: 'jwt' })) };
  });

  describe('codes', () => {
    it('are six digits, bound to the phone they were sent to', () => {
      for (let i = 0; i < 50; i++) expect(generateOtp()).toMatch(/^\d{6}$/);
      const h = hashOtp(PHONE, '123456');
      expect(otpMatches(PHONE, '123456', h)).toBe(true);
      expect(otpMatches('+966512345678', '123456', h)).toBe(false);
      expect(otpMatches(PHONE, '12345', h)).toBe(false);
      expect(otpMatches(PHONE, '1234567', h)).toBe(false);
      expect(otpMatches(PHONE, '١٢٣٤٥٦', h)).toBe(false); // the DTO converts digits first
      expect(otpMatches(PHONE, undefined as any, h)).toBe(false);
    });

    it('expire after 5 minutes: the stored expiry and the lookup both use it', async () => {
      prisma.phoneOtp.findMany.mockResolvedValue([]);
      prisma.phoneOtp.create.mockResolvedValue({});
      await expect(make().requestCode(PHONE, NOW)).resolves.toMatchObject({
        sent: true,
        expiresInSeconds: OTP_TTL_MS / 1000,
        resendInSeconds: OTP_RESEND_MS / 1000,
      });
      expect(prisma.phoneOtp.create.mock.calls[0][0].data.expiresAt).toEqual(new Date(NOW.getTime() + OTP_TTL_MS));

      // An expired code is simply not found: 401 without spending an attempt.
      prisma.phoneOtp.findFirst.mockResolvedValue(null);
      await expect(make().verify(PHONE, '123456', undefined, NOW)).rejects.toBeInstanceOf(UnauthorizedException);
      expect(prisma.phoneOtp.findFirst.mock.calls[0][0].where).toEqual({ phone: PHONE, consumedAt: null, expiresAt: { gt: NOW } });
      expect(prisma.phoneOtp.updateMany).not.toHaveBeenCalled();
    });

    it('take the attempt slot before comparing, then consume the code exactly once', async () => {
      prisma.phoneOtp.findFirst.mockResolvedValue(otp({ attempts: OTP_MAX_ATTEMPTS - 1 }));
      prisma.phoneOtp.updateMany.mockResolvedValue({ count: 1 });
      prisma.user.findUnique.mockResolvedValue(user());
      await make().verify(PHONE, '123456', undefined, NOW);
      expect(prisma.phoneOtp.updateMany.mock.calls).toEqual([
        [{ where: { id: 'o1', consumedAt: null, attempts: { lt: OTP_MAX_ATTEMPTS } }, data: { attempts: { increment: 1 } } }],
        [{ where: { id: 'o1', consumedAt: null }, data: { consumedAt: NOW } }],
      ]);
    });
  });

  describe('development fallback', () => {
    const env = process.env.NODE_ENV;
    afterEach(() => {
      process.env.NODE_ENV = env;
    });

    it('without WhatsApp, outside production: stores the code, sends nothing', async () => {
      process.env.NODE_ENV = 'test';
      prisma.phoneOtp.findMany.mockResolvedValue([]);
      prisma.phoneOtp.create.mockResolvedValue({});
      await expect(make(false).requestCode(PHONE, NOW)).resolves.toMatchObject({ sent: true });
      expect(provider.calls).toHaveLength(0);
    });

    it('without WhatsApp in production: 503', async () => {
      process.env.NODE_ENV = 'production';
      prisma.phoneOtp.findMany.mockResolvedValue([]);
      prisma.phoneOtp.create.mockResolvedValue({});
      await expect(make(false).requestCode(PHONE, NOW)).rejects.toBeInstanceOf(ServiceUnavailableException);
    });
  });

  describe('verify', () => {
    beforeEach(() => {
      prisma.phoneOtp.findFirst.mockResolvedValue(otp());
      prisma.phoneOtp.updateMany.mockResolvedValue({ count: 1 });
    });

    it('the business app signs in an existing trader by phone', async () => {
      prisma.user.findUnique.mockResolvedValue(user({ role: 'TRADER', traderProfile: { isActive: true } }));
      await expect(make().verify(PHONE, '123456', undefined, NOW, undefined, 'business')).resolves.toMatchObject({
        token: 'jwt',
        isNewUser: false,
        user: { role: 'TRADER' },
      });
      expect(prisma.user.create).not.toHaveBeenCalled();
    });

    it.each([
      ['an inactive account', { isActive: false }],
      ['a deactivated trader profile', { role: 'TRADER', traderProfile: { isActive: false } }],
      ['an anonymised (deleted) account', { anonymizedAt: NOW }],
    ])('refuses %s with 403', async (_label, over) => {
      prisma.user.findUnique.mockResolvedValue(user(over as Record<string, unknown>));
      await expect(make().verify(PHONE, '123456', undefined, NOW)).rejects.toBeInstanceOf(ForbiddenException);
      expect(auth.sessionFor).not.toHaveBeenCalled();
    });

    it('two first sign-ins of one phone: the loser signs in to the winner\'s account', async () => {
      prisma.user.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce(user({ id: 'winner' }));
      prisma.user.create.mockRejectedValue(Object.assign(new Error('Unique constraint'), { code: 'P2002' }));
      await expect(make().verify(PHONE, '123456', undefined, NOW)).resolves.toMatchObject({ user: { id: 'winner' }, isNewUser: false });
    });

    it('other database errors on sign-up are not swallowed', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.user.create.mockRejectedValue(Object.assign(new Error('deadlock'), { code: 'P2034' }));
      await expect(make().verify(PHONE, '123456', undefined, NOW)).rejects.toThrow('deadlock');
    });
  });

  describe('link', () => {
    it('attaches a proven phone to the signed-in account', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.phoneOtp.findFirst.mockResolvedValue(otp());
      prisma.phoneOtp.updateMany.mockResolvedValue({ count: 1 });
      prisma.user.update.mockResolvedValue({});
      await expect(make().link('u1', PHONE, '123456', NOW)).resolves.toEqual({ linked: true, phone: PHONE });
      expect(prisma.user.update).toHaveBeenCalledWith({ where: { id: 'u1' }, data: { loginPhone: PHONE, loginPhoneVerifiedAt: NOW } });
    });

    it('re-proving my own phone is fine', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'u1' });
      prisma.phoneOtp.findFirst.mockResolvedValue(otp());
      prisma.phoneOtp.updateMany.mockResolvedValue({ count: 1 });
      prisma.user.update.mockResolvedValue({});
      await expect(make().link('u1', PHONE, '123456', NOW)).resolves.toEqual({ linked: true, phone: PHONE });
    });

    it('a wrong code links nothing', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.phoneOtp.findFirst.mockResolvedValue(otp());
      prisma.phoneOtp.updateMany.mockResolvedValue({ count: 1 });
      await expect(make().link('u1', PHONE, '000000', NOW)).rejects.toBeInstanceOf(UnauthorizedException);
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('losing the race to another account is a 409, not a 500', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.phoneOtp.findFirst.mockResolvedValue(otp());
      prisma.phoneOtp.updateMany.mockResolvedValue({ count: 1 });
      prisma.user.update.mockRejectedValue(Object.assign(new Error('dup'), { code: 'P2002' }));
      await expect(make().link('u1', PHONE, '123456', NOW)).rejects.toBeInstanceOf(ConflictException);
    });
  });

  it('stores a supported language for the account', async () => {
    prisma.user.update.mockResolvedValue({});
    await expect(make().setLocale('u1', 'en-GB')).resolves.toEqual({ locale: 'en' });
    await expect(make().setLocale('u1', 'fr')).resolves.toEqual({ locale: 'ar' });
    expect(prisma.user.update).toHaveBeenLastCalledWith({ where: { id: 'u1' }, data: { locale: 'ar' } });
  });
});
