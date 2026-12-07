import { BadRequestException, ForbiddenException, HttpException, HttpStatus, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { createHash, createHmac, randomInt, timingSafeEqual } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from '../common/mail/mail.service';
import { getJwtSecret } from '../common/config/jwt.config';
import { t } from '../i18n/i18n';
import { emailVerificationCodeEmail, signInMethodsEmail, SignInChangeEvent } from './email-verification.email';

/** Security audit 2026-12-07 (pre-account takeover): rules of the emailed code. */
export const EMAIL_CODE_TTL_MS = 15 * 60_000;
export const EMAIL_CODE_MAX_ATTEMPTS = 5;
export const EMAIL_CODE_RESEND_MS = 60_000;
export const EMAIL_CODE_MAX_PER_HOUR = 5;

export function emailHash(email: string): string {
  return createHash('sha256').update(email.trim().toLowerCase()).digest('hex');
}

/** Keyed hash: a leaked table cannot be brute-forced offline. */
export function hashEmailCode(userId: string, code: string): string {
  return createHmac('sha256', getJwtSecret()).update(`email-verify:${userId}:${code}`).digest('hex');
}

function codeMatches(userId: string, code: string, stored: string): boolean {
  if (typeof code !== 'string' || !/^\d{6}$/.test(code)) return false;
  const a = Buffer.from(hashEmailCode(userId, code), 'utf8');
  const b = Buffer.from(stored, 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Whether linking a sign-in phone must wait for a verified email: an
 * email-registered account that has not proven its address and has no proven
 * phone yet. Phone-first accounts (signed up with an OTP) are unaffected.
 */
export function mustVerifyEmailBeforeLink(user: { email: string | null; emailVerifiedAt: Date | null; loginPhone: string | null }): boolean {
  return !!user.email && !user.emailVerifiedAt && !user.loginPhone;
}

/**
 * A phone was linked LATER to an account (not the phone the account signed up
 * with): its loginPhoneVerifiedAt is clearly after the account's creation.
 */
export function phoneLinkedAfterSignup(user: { createdAt: Date; loginPhone: string | null; loginPhoneVerifiedAt: Date | null }): boolean {
  if (!user.loginPhone) return false;
  if (!user.loginPhoneVerifiedAt) return true;
  return user.loginPhoneVerifiedAt.getTime() - user.createdAt.getTime() > 60_000;
}

/**
 * Email verification by a 6-digit code (hashed, single use, 15 minutes,
 * 5 attempts, 60 s resend, 5 an hour).
 */
@Injectable()
export class EmailVerificationService {
  private readonly logger = new Logger(EmailVerificationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
  ) {}

  private invalid(locale?: string | null) {
    return new BadRequestException({ statusCode: HttpStatus.BAD_REQUEST, code: 'EMAIL_CODE_INVALID', message: t(locale, 'auth.email.codeInvalid') });
  }

  /** Sends a new code to the account's current address. Throws 429 inside the resend window or past 5 an hour. */
  async send(userId: string, now = new Date(), locale?: string | null) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, name: true, locale: true, emailVerifiedAt: true },
    });
    if (!user) throw new NotFoundException('User not found');
    const lang = locale ?? user.locale;
    if (!user.email) {
      throw new BadRequestException({ statusCode: HttpStatus.BAD_REQUEST, code: 'NO_EMAIL', message: t(lang, 'auth.email.none') });
    }
    if (user.emailVerifiedAt) return { sent: false, verified: true as const };

    const recent = await this.prisma.emailVerificationCode.findMany({
      where: { userId, createdAt: { gte: new Date(now.getTime() - 3_600_000) } },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    });
    if (recent[0] && now.getTime() - recent[0].createdAt.getTime() < EMAIL_CODE_RESEND_MS) {
      throw new HttpException(
        { statusCode: HttpStatus.TOO_MANY_REQUESTS, code: 'EMAIL_CODE_WAIT', message: t(lang, 'auth.email.wait') },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    if (recent.length >= EMAIL_CODE_MAX_PER_HOUR) {
      throw new HttpException(
        { statusCode: HttpStatus.TOO_MANY_REQUESTS, code: 'EMAIL_CODE_TOO_MANY', message: t(lang, 'auth.email.tooMany') },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    await this.prisma.emailVerificationCode.create({
      data: {
        userId,
        emailHash: emailHash(user.email),
        codeHash: hashEmailCode(userId, code),
        expiresAt: new Date(now.getTime() + EMAIL_CODE_TTL_MS),
      },
    });
    const { subject, html } = emailVerificationCodeEmail({ name: user.name, code, expiresInMinutes: EMAIL_CODE_TTL_MS / 60_000, locale: lang });
    const result = await this.mail.send({ to: user.email, subject, html });
    if (!result.sent) {
      this.logger.error(`Email verification code for user ${userId} could not be delivered: ${result.reason}`);
      if (process.env.NODE_ENV !== 'production') this.logger.warn(`[dev] email verification code for ${userId}: ${code}`);
    }
    return {
      sent: true,
      verified: false as const,
      expiresInSeconds: EMAIL_CODE_TTL_MS / 1000,
      resendInSeconds: EMAIL_CODE_RESEND_MS / 1000,
    };
  }

  /** Right after sign-up / an email change: never fails the caller. */
  async sendQuietly(userId: string): Promise<void> {
    try {
      await this.send(userId);
    } catch (err) {
      this.logger.warn(`Could not send the email verification code to ${userId}: ${(err as Error)?.message ?? err}`);
    }
  }

  /** Spends a valid code for the account's current address and marks it verified. 400 otherwise. */
  async verify(userId: string, code: string, now = new Date(), locale?: string | null) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, locale: true, emailVerifiedAt: true },
    });
    if (!user) throw new NotFoundException('User not found');
    const lang = locale ?? user.locale;
    if (!user.email) {
      throw new BadRequestException({ statusCode: HttpStatus.BAD_REQUEST, code: 'NO_EMAIL', message: t(lang, 'auth.email.none') });
    }
    if (user.emailVerifiedAt) return { verified: true, emailVerifiedAt: user.emailVerifiedAt };

    const row = await this.prisma.emailVerificationCode.findFirst({
      where: { userId, emailHash: emailHash(user.email), consumedAt: null, expiresAt: { gt: now } },
      orderBy: { createdAt: 'desc' },
    });
    if (!row || row.attempts >= EMAIL_CODE_MAX_ATTEMPTS) throw this.invalid(lang);
    // One attempt taken atomically before comparing (parallel guesses cannot pass the cap).
    const slot = await this.prisma.emailVerificationCode.updateMany({
      where: { id: row.id, consumedAt: null, attempts: { lt: EMAIL_CODE_MAX_ATTEMPTS } },
      data: { attempts: { increment: 1 } },
    });
    if (slot.count !== 1 || !codeMatches(userId, code, row.codeHash)) throw this.invalid(lang);
    const claimed = await this.prisma.emailVerificationCode.updateMany({
      where: { id: row.id, consumedAt: null },
      data: { consumedAt: now },
    });
    if (claimed.count !== 1) throw this.invalid(lang);
    // Only if the address is still the one the code was sent to.
    const done = await this.prisma.user.updateMany({
      where: { id: userId, email: user.email, emailVerifiedAt: null },
      data: { emailVerifiedAt: now },
    });
    if (done.count !== 1) {
      const fresh = await this.prisma.user.findUnique({ where: { id: userId }, select: { emailVerifiedAt: true } });
      if (!fresh?.emailVerifiedAt) throw this.invalid(lang);
      return { verified: true, emailVerifiedAt: fresh.emailVerifiedAt };
    }
    return { verified: true, emailVerifiedAt: now };
  }

  /** 403 EMAIL_NOT_VERIFIED when this account must verify its email before linking a phone. */
  async assertMayLinkPhone(userId: string, locale?: string | null): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { email: true, emailVerifiedAt: true, loginPhone: true, locale: true },
    });
    if (user && mustVerifyEmailBeforeLink(user)) {
      throw new ForbiddenException({
        statusCode: HttpStatus.FORBIDDEN,
        code: 'EMAIL_NOT_VERIFIED',
        message: t(locale ?? user.locale, 'auth.email.verifyFirst'),
      });
    }
  }

  /** The "your sign-in methods" notice after a password reset or a phone link. Never throws. */
  async notifySignInMethods(userId: string, event: SignInChangeEvent, opts: { phoneRemoved?: boolean } = {}): Promise<void> {
    try {
      const user = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { email: true, name: true, locale: true, loginPhone: true },
      });
      if (!user?.email) return;
      const { subject, html } = signInMethodsEmail({
        name: user.name,
        event,
        email: user.email,
        loginPhone: user.loginPhone,
        phoneRemoved: opts.phoneRemoved,
        locale: user.locale,
      });
      const result = await this.mail.send({ to: user.email, subject, html });
      if (!result.sent) this.logger.error(`Sign-in methods notice (${event}) for user ${userId} not delivered: ${result.reason}`);
    } catch (err) {
      this.logger.error(`Sign-in methods notice (${event}) for user ${userId} failed: ${(err as Error)?.message ?? err}`);
    }
  }
}
