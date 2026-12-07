import { BadRequestException, ForbiddenException, HttpException } from '@nestjs/common';
import { createMockPrisma } from '../../test/helpers/prisma.mock';
import {
  EMAIL_CODE_MAX_ATTEMPTS,
  EmailVerificationService,
  emailHash,
  hashEmailCode,
  mustVerifyEmailBeforeLink,
  phoneLinkedAfterSignup,
} from './email-verification.service';
import { signInMethodsEmail } from './email-verification.email';

/** Security audit 2026-12-07 (MAJOR 2): pre-account takeover → email verification. */
describe('EmailVerificationService', () => {
  const NOW = new Date('2026-12-07T10:00:00Z');
  let prisma: ReturnType<typeof createMockPrisma>;
  let mail: { send: jest.Mock; isConfigured: boolean };
  let service: EmailVerificationService;

  const user = (over: Record<string, unknown> = {}) => ({
    id: 'u1',
    email: 'Owner@Example.com',
    name: 'Owner',
    locale: 'ar',
    emailVerifiedAt: null,
    ...over,
  });

  beforeEach(() => {
    process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-that-is-long-enough-for-jwt-config-0123456789';
    prisma = createMockPrisma(['user', 'emailVerificationCode']);
    mail = { send: jest.fn(async () => ({ sent: true })), isConfigured: true };
    service = new EmailVerificationService(prisma as any, mail as any);
  });

  describe('send', () => {
    it('stores only hashes (15-minute expiry) and emails a 6-digit code', async () => {
      prisma.user.findUnique.mockResolvedValue(user());
      prisma.emailVerificationCode.findMany.mockResolvedValue([]);
      prisma.emailVerificationCode.create.mockResolvedValue({});
      const res = await service.send('u1', NOW);
      expect(res).toMatchObject({ sent: true, expiresInSeconds: 900 });
      const data = prisma.emailVerificationCode.create.mock.calls[0][0].data;
      expect(data.emailHash).toBe(emailHash('owner@example.com'));
      expect(data.expiresAt.getTime() - NOW.getTime()).toBe(15 * 60_000);
      const html: string = mail.send.mock.calls[0][0].html;
      const code = /(\d{6})</.exec(html)![1];
      expect(data.codeHash).toBe(hashEmailCode('u1', code));
      expect(JSON.stringify(data)).not.toContain(code);
      expect(mail.send.mock.calls[0][0].to).toBe('Owner@Example.com');
      expect(mail.send.mock.calls[0][0].subject).toMatch(/رمز التحقق/);
    });

    it('throttles: 60 s between codes, 5 an hour', async () => {
      prisma.user.findUnique.mockResolvedValue(user());
      prisma.emailVerificationCode.findMany.mockResolvedValue([{ createdAt: new Date(NOW.getTime() - 30_000) }]);
      await expect(service.send('u1', NOW)).rejects.toBeInstanceOf(HttpException);
      prisma.emailVerificationCode.findMany.mockResolvedValue(Array.from({ length: 5 }, (_, i) => ({ createdAt: new Date(NOW.getTime() - (i + 2) * 300_000) })));
      await expect(service.send('u1', NOW)).rejects.toBeInstanceOf(HttpException);
      expect(prisma.emailVerificationCode.create).not.toHaveBeenCalled();
    });

    it('does nothing for an already verified address', async () => {
      prisma.user.findUnique.mockResolvedValue(user({ emailVerifiedAt: NOW }));
      await expect(service.send('u1', NOW)).resolves.toMatchObject({ sent: false, verified: true });
      expect(mail.send).not.toHaveBeenCalled();
    });
  });

  describe('verify', () => {
    const row = (over: Record<string, unknown> = {}) => ({
      id: 'c1',
      userId: 'u1',
      emailHash: emailHash('owner@example.com'),
      codeHash: hashEmailCode('u1', '123456'),
      attempts: 0,
      consumedAt: null,
      expiresAt: new Date(NOW.getTime() + 60_000),
      ...over,
    });

    beforeEach(() => {
      prisma.user.findUnique.mockResolvedValue(user());
      prisma.emailVerificationCode.updateMany.mockResolvedValue({ count: 1 });
      prisma.user.updateMany.mockResolvedValue({ count: 1 });
    });

    it('a right code marks the address verified (single use, only for the address it was sent to)', async () => {
      prisma.emailVerificationCode.findFirst.mockResolvedValue(row());
      await expect(service.verify('u1', '123456', NOW)).resolves.toMatchObject({ verified: true });
      expect(prisma.emailVerificationCode.findFirst.mock.calls[0][0].where).toMatchObject({
        userId: 'u1',
        emailHash: emailHash('owner@example.com'),
        consumedAt: null,
      });
      expect(prisma.user.updateMany).toHaveBeenCalledWith({
        where: { id: 'u1', email: 'Owner@Example.com', emailVerifiedAt: null },
        data: { emailVerifiedAt: NOW },
      });
    });

    it('a wrong code is refused and spends an attempt', async () => {
      prisma.emailVerificationCode.findFirst.mockResolvedValue(row());
      await expect(service.verify('u1', '000000', NOW)).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.emailVerificationCode.updateMany.mock.calls[0][0].data).toEqual({ attempts: { increment: 1 } });
      expect(prisma.user.updateMany).not.toHaveBeenCalled();
    });

    it('refuses once the attempts are used up, even with the right code', async () => {
      prisma.emailVerificationCode.findFirst.mockResolvedValue(row({ attempts: EMAIL_CODE_MAX_ATTEMPTS }));
      await expect(service.verify('u1', '123456', NOW)).rejects.toBeInstanceOf(BadRequestException);
    });

    it('refuses when there is no live code (expired or consumed)', async () => {
      prisma.emailVerificationCode.findFirst.mockResolvedValue(null);
      await expect(service.verify('u1', '123456', NOW)).rejects.toBeInstanceOf(BadRequestException);
    });

    it('only one of two concurrent verifies wins', async () => {
      prisma.emailVerificationCode.findFirst.mockResolvedValue(row());
      prisma.emailVerificationCode.updateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
      await expect(service.verify('u1', '123456', NOW)).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('phone link gate', () => {
    it('an email-registered account must verify its email before linking a phone', async () => {
      prisma.user.findUnique.mockResolvedValue({ email: 'a@b.com', emailVerifiedAt: null, loginPhone: null, locale: 'en' });
      await expect(service.assertMayLinkPhone('u1')).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('verified email accounts and phone-first accounts are unaffected', async () => {
      prisma.user.findUnique.mockResolvedValue({ email: 'a@b.com', emailVerifiedAt: NOW, loginPhone: null, locale: 'en' });
      await expect(service.assertMayLinkPhone('u1')).resolves.toBeUndefined();
      prisma.user.findUnique.mockResolvedValue({ email: null, emailVerifiedAt: null, loginPhone: '+201012345678', locale: 'ar' });
      await expect(service.assertMayLinkPhone('u1')).resolves.toBeUndefined();
    });

    it('rule helpers', () => {
      expect(mustVerifyEmailBeforeLink({ email: 'a@b.com', emailVerifiedAt: null, loginPhone: null })).toBe(true);
      expect(mustVerifyEmailBeforeLink({ email: null, emailVerifiedAt: null, loginPhone: null })).toBe(false);
      expect(mustVerifyEmailBeforeLink({ email: 'a@b.com', emailVerifiedAt: null, loginPhone: '+201012345678' })).toBe(false);
      const createdAt = new Date('2026-01-01T00:00:00Z');
      expect(phoneLinkedAfterSignup({ createdAt, loginPhone: '+20', loginPhoneVerifiedAt: createdAt })).toBe(false);
      expect(phoneLinkedAfterSignup({ createdAt, loginPhone: '+20', loginPhoneVerifiedAt: new Date('2026-01-03T00:00:00Z') })).toBe(true);
      expect(phoneLinkedAfterSignup({ createdAt, loginPhone: null, loginPhoneVerifiedAt: null })).toBe(false);
    });
  });

  it('the sign-in methods notice lists the email and the masked phone', async () => {
    prisma.user.findUnique.mockResolvedValue({ email: 'a@b.com', name: 'A', locale: 'en', loginPhone: '+201012345678' });
    await service.notifySignInMethods('u1', 'PHONE_LINKED');
    const html: string = mail.send.mock.calls[0][0].html;
    expect(html).toContain('a@b.com');
    expect(html).toContain('5678');
    expect(html).not.toContain('+201012345678');
    expect(signInMethodsEmail({ event: 'PASSWORD_RESET', email: 'a@b.com', phoneRemoved: true }).html).toMatch(/أُزيل رقم الهاتف/);
  });
});
