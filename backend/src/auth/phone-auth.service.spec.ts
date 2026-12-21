import { HttpException, ServiceUnavailableException, UnauthorizedException, ConflictException, NotFoundException } from '@nestjs/common';
import { createMockPrisma } from '../../test/helpers/prisma.mock';
import { FakeWhatsAppProvider } from '../whatsapp/testing/fake-provider';
import { readWhatsAppEnv } from '../whatsapp/whatsapp.env';
import { PhoneAuthService, OTP_TEMPLATE } from './phone-auth.service';
import { hashOtp } from './phone-otp.util';

describe('PhoneAuthService', () => {
  const PHONE = '+201012345678';
  const NOW = new Date('2026-12-01T10:00:00Z');
  let prisma: ReturnType<typeof createMockPrisma>;
  let provider: FakeWhatsAppProvider;
  let auth: { sessionFor: jest.Mock };
  let service: PhoneAuthService;

  const user = (over: Record<string, unknown> = {}) => ({
    id: 'u1',
    email: null,
    name: 'عميل مونترا',
    phone: PHONE,
    loginPhone: PHONE,
    role: 'CUSTOMER',
    isActive: true,
    anonymizedAt: null,
    tokenVersion: 0,
    traderProfile: null,
    createdAt: NOW,
    updatedAt: NOW,
    ...over,
  });

  beforeEach(() => {
    process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-that-is-long-enough-for-jwt-config-0123456789';
    prisma = createMockPrisma(['phoneOtp', 'user']);
    provider = new FakeWhatsAppProvider();
    auth = { sessionFor: jest.fn((u) => ({ user: { id: u.id }, token: 'jwt' })) };
    service = new PhoneAuthService(prisma as any, auth as any, provider, {
      ...readWhatsAppEnv({}),
      enabled: true,
    });
  });

  describe('requestCode', () => {
    it('stores a hashed code and sends it with the OTP template', async () => {
      prisma.phoneOtp.findMany.mockResolvedValue([]);
      prisma.phoneOtp.create.mockResolvedValue({});
      await expect(service.requestCode(PHONE, NOW)).resolves.toMatchObject({ sent: true });

      const stored = prisma.phoneOtp.create.mock.calls[0][0].data;
      expect(stored.phone).toBe(PHONE);
      expect(stored.codeHash).toMatch(/^[0-9a-f]{64}$/);
      const [name, chatId, template] = provider.calls[0] as any[];
      expect(name).toBe('sendTemplate');
      expect(chatId).toBe('201012345678@c.us');
      expect(template.name).toBe(OTP_TEMPLATE);
      expect(template.lang).toBe('ar');
      expect(stored.codeHash).toBe(hashOtp(PHONE, template.params[0]));
    });

    it('refuses a resend within a minute and more than five codes an hour', async () => {
      prisma.phoneOtp.findMany.mockResolvedValue([{ createdAt: new Date(NOW.getTime() - 30_000) }]);
      await expect(service.requestCode(PHONE, NOW)).rejects.toBeInstanceOf(HttpException);

      prisma.phoneOtp.findMany.mockResolvedValue(
        Array.from({ length: 5 }, (_, i) => ({ createdAt: new Date(NOW.getTime() - (i + 2) * 600_000) })),
      );
      await expect(service.requestCode(PHONE, NOW)).rejects.toBeInstanceOf(HttpException);
      expect(prisma.phoneOtp.create).not.toHaveBeenCalled();
    });

    it('reports a WhatsApp failure as 503', async () => {
      prisma.phoneOtp.findMany.mockResolvedValue([]);
      prisma.phoneOtp.create.mockResolvedValue({});
      provider.failSendText = new Error('meta down');
      await expect(service.requestCode(PHONE, NOW)).rejects.toBeInstanceOf(ServiceUnavailableException);
    });
  });

  describe('SMS channel', () => {
    const sms = () => ({ name: 'sms' as const, isEnabled: jest.fn(() => true), send: jest.fn(async () => undefined) });
    const withSms = (channel: ReturnType<typeof sms>) =>
      new PhoneAuthService(prisma as any, auth as any, provider, { ...readWhatsAppEnv({}), enabled: true }, channel as any);

    beforeEach(() => {
      prisma.phoneOtp.findMany.mockResolvedValue([]);
      prisma.phoneOtp.create.mockResolvedValue({});
    });

    it('sends by SMS when asked, skipping WhatsApp', async () => {
      const channel = sms();
      const r = await withSms(channel).requestCode(PHONE, NOW, 'en', 'sms');
      expect(r).toMatchObject({ channel: 'sms', smsAvailable: true });
      expect(provider.calls).toHaveLength(0);
      const [to, code, locale] = channel.send.mock.calls[0] as any[];
      expect(to).toBe(PHONE);
      expect(locale).toBe('en');
      expect(prisma.phoneOtp.create.mock.calls[0][0].data.codeHash).toBe(hashOtp(PHONE, code));
    });

    it('falls back to SMS when WhatsApp fails', async () => {
      const channel = sms();
      provider.failSendText = new Error('meta down');
      await expect(withSms(channel).requestCode(PHONE, NOW)).resolves.toMatchObject({ channel: 'sms' });
      expect(channel.send).toHaveBeenCalledTimes(1);
    });

    it('refuses channel=sms when SMS is not configured, before storing a code', async () => {
      await expect(service.requestCode(PHONE, NOW, 'ar', 'sms')).rejects.toBeInstanceOf(ServiceUnavailableException);
      expect(prisma.phoneOtp.create).not.toHaveBeenCalled();
    });

    it('keeps the cooldown for SMS too', async () => {
      prisma.phoneOtp.findMany.mockResolvedValue([{ createdAt: new Date(NOW.getTime() - 30_000) }]);
      await expect(withSms(sms()).requestCode(PHONE, NOW, 'ar', 'sms')).rejects.toBeInstanceOf(HttpException);
    });
  });

  describe('store review sign-in', () => {
    const REVIEW = '+201000000001';
    afterEach(() => {
      delete process.env.REVIEW_LOGIN_PHONES;
      delete process.env.REVIEW_LOGIN_CODE;
    });

    it('stores the fixed code for a review number and sends nothing', async () => {
      process.env.REVIEW_LOGIN_PHONES = REVIEW;
      process.env.REVIEW_LOGIN_CODE = '246810';
      const reviewService = new PhoneAuthService(prisma as any, auth as any, provider, { ...readWhatsAppEnv({}), enabled: true });
      prisma.phoneOtp.findMany.mockResolvedValue([]);
      prisma.phoneOtp.create.mockResolvedValue({});
      await reviewService.requestCode(REVIEW, NOW);
      expect(provider.calls).toHaveLength(0);
      expect(prisma.phoneOtp.create.mock.calls[0][0].data.codeHash).toBe(hashOtp(REVIEW, '246810'));
    });

    it('is off when only one variable is set', async () => {
      process.env.REVIEW_LOGIN_PHONES = REVIEW;
      const reviewService = new PhoneAuthService(prisma as any, auth as any, provider, { ...readWhatsAppEnv({}), enabled: true });
      prisma.phoneOtp.findMany.mockResolvedValue([]);
      prisma.phoneOtp.create.mockResolvedValue({});
      await reviewService.requestCode(REVIEW, NOW);
      expect(provider.calls).toHaveLength(1);
    });
  });

  describe('verify', () => {
    const otp = (over: Record<string, unknown> = {}) => ({
      id: 'o1',
      phone: PHONE,
      codeHash: hashOtp(PHONE, '123456'),
      attempts: 0,
      ...over,
    });

    it('signs in the account that owns the phone', async () => {
      prisma.phoneOtp.findFirst.mockResolvedValue(otp());
      prisma.phoneOtp.updateMany.mockResolvedValue({ count: 1 });
      prisma.user.findUnique.mockResolvedValue(user());
      await expect(service.verify(PHONE, '123456', undefined, NOW)).resolves.toMatchObject({
        token: 'jwt',
        isNewUser: false,
      });
      expect(prisma.user.create).not.toHaveBeenCalled();
    });

    it('creates a customer account the first time', async () => {
      prisma.phoneOtp.findFirst.mockResolvedValue(otp());
      prisma.phoneOtp.updateMany.mockResolvedValue({ count: 1 });
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.user.create.mockImplementation(async ({ data }: any) => user({ ...data, id: 'new' }));
      const r = await service.verify(PHONE, '123456', ' أحمد ', NOW, 'en-GB');
      expect(r.isNewUser).toBe(true);
      expect(prisma.user.create.mock.calls[0][0].data).toMatchObject({
        name: 'أحمد',
        loginPhone: PHONE,
        locale: 'en',
        role: 'CUSTOMER',
      });
      expect(prisma.user.create.mock.calls[0][0].data.email).toBeUndefined();
    });

    it('counts a wrong code and rejects it', async () => {
      prisma.phoneOtp.findFirst.mockResolvedValue(otp());
      prisma.phoneOtp.updateMany.mockResolvedValue({ count: 1 });
      await expect(service.verify(PHONE, '000000', undefined, NOW)).rejects.toBeInstanceOf(UnauthorizedException);
      expect(prisma.phoneOtp.updateMany).toHaveBeenCalledWith({
        where: { id: 'o1', consumedAt: null, attempts: { lt: 5 } },
        data: { attempts: { increment: 1 } },
      });
      // Never consumed: only the attempt was taken.
      expect(prisma.phoneOtp.updateMany).toHaveBeenCalledTimes(1);
    });

    it('refuses even the right code once concurrent guesses used up the attempts', async () => {
      prisma.phoneOtp.findFirst.mockResolvedValue(otp({ attempts: 4 }));
      prisma.phoneOtp.updateMany.mockResolvedValueOnce({ count: 0 });
      await expect(service.verify(PHONE, '123456', undefined, NOW)).rejects.toBeInstanceOf(UnauthorizedException);
      expect(prisma.user.findUnique).not.toHaveBeenCalled();
    });

    it('rejects a burned code even when it is right', async () => {
      prisma.phoneOtp.findFirst.mockResolvedValue(otp({ attempts: 5 }));
      await expect(service.verify(PHONE, '123456', undefined, NOW)).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it('lets only one of two concurrent verifies win', async () => {
      prisma.phoneOtp.findFirst.mockResolvedValue(otp());
      // The attempt is taken, then the other verify consumed the code first.
      prisma.phoneOtp.updateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
      await expect(service.verify(PHONE, '123456', undefined, NOW)).rejects.toBeInstanceOf(UnauthorizedException);
    });
  });

  describe('requestCode for a Saudi number', () => {
    it('sends to the international chat id in the requested language', async () => {
      prisma.phoneOtp.findMany.mockResolvedValue([]);
      prisma.phoneOtp.create.mockResolvedValue({});
      await service.requestCode('+966512345678', NOW, 'en');
      expect(provider.calls[0][1]).toBe('966512345678@c.us');
      expect((provider.calls[0][2] as any).lang).toBe('en');
    });
  });

  describe('verify from the business app', () => {
    it('does not create a customer account for an unknown number', async () => {
      prisma.phoneOtp.findFirst.mockResolvedValue({ id: 'o1', phone: PHONE, codeHash: hashOtp(PHONE, '123456'), attempts: 0 });
      prisma.phoneOtp.updateMany.mockResolvedValue({ count: 1 });
      prisma.user.findUnique.mockResolvedValue(null);
      await expect(service.verify(PHONE, '123456', undefined, NOW, undefined, 'business')).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.user.create).not.toHaveBeenCalled();
    });
  });

  describe('link', () => {
    it('refuses a phone another account already signs in with', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'other' });
      await expect(service.link('u1', PHONE, '123456', NOW)).rejects.toBeInstanceOf(ConflictException);
      expect(prisma.phoneOtp.findFirst).not.toHaveBeenCalled();
    });
  });

  describe('an account opened for the number by an admin or the WhatsApp bot', () => {
    it('is the SAME account after signing in with the code, history included', async () => {
      prisma.phoneOtp.findMany.mockResolvedValue([]);
      prisma.phoneOtp.create.mockResolvedValue({});
      await service.requestCode(PHONE, NOW);
      const code = (provider.calls[0] as any[])[2].params[0];
      prisma.phoneOtp.findFirst.mockResolvedValue({ id: 'o1', codeHash: hashOtp(PHONE, code), attempts: 0, expiresAt: new Date(NOW.getTime() + 60_000) });
      prisma.phoneOtp.updateMany.mockResolvedValue({ count: 1 });
      prisma.phoneOtp.update.mockResolvedValue({});
      prisma.user.findUnique.mockResolvedValue(user({ id: 'shadow1', isShadow: true, claimedAt: null, loginPhoneVerifiedAt: null }));
      prisma.user.update.mockResolvedValue({});
      const res: any = await service.verify(PHONE, code, undefined, NOW);
      expect(res.user?.id).toBe('shadow1');
      expect(prisma.user.create).not.toHaveBeenCalled();
      expect(prisma.user.update.mock.calls.some(([c]: any[]) => c.where.id === 'shadow1' && c.data.claimedAt)).toBe(true);
    });
  });
});
