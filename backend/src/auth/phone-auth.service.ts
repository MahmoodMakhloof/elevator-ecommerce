import {
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { WhatsAppProvider } from '../whatsapp/providers/whatsapp.provider';
import { WHATSAPP_ENV, WhatsAppEnv } from '../whatsapp/whatsapp.env';
import { AuthService } from './auth.service';
import { chatIdFromE164 } from '../common/phone/international-phone';
import { normalizeLocale, whatsappLang } from '../i18n/i18n';
import {
  OTP_MAX_ATTEMPTS,
  OTP_MAX_PER_HOUR,
  OTP_RESEND_MS,
  OTP_TTL_MS,
  generateOtp,
  hashOtp,
  otpMatches,
} from './phone-otp.util';

/** Approved authentication template (copy-code button). */
export const OTP_TEMPLATE = 'montra_otp';

const DEFAULT_NAME = 'عميل مونترا';

/**
 * Phone sign-in (any country, E.164): a 6-digit code sent over WhatsApp. Verifying it signs in the
 * account that owns the phone (User.loginPhone), creating a CUSTOMER account
 * the first time. A phone is only ever attached to an account by proving it:
 * legacy `User.phone` values were typed by hand and are never matched.
 */
@Injectable()
export class PhoneAuthService {
  private readonly logger = new Logger(PhoneAuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
    private readonly whatsapp: WhatsAppProvider,
    @Inject(WHATSAPP_ENV) private readonly env: WhatsAppEnv,
  ) {}

  /** `phone` is E.164 (the DTO normalises it); `locale` picks the template language. */
  async requestCode(phone: string, now = new Date(), locale?: string | null): Promise<{ sent: true; expiresInSeconds: number; resendInSeconds: number }> {
    const recent = await this.prisma.phoneOtp.findMany({
      where: { phone, createdAt: { gte: new Date(now.getTime() - 3_600_000) } },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    });
    if (recent[0] && now.getTime() - recent[0].createdAt.getTime() < OTP_RESEND_MS) {
      throw new HttpException('Please wait before requesting another code', HttpStatus.TOO_MANY_REQUESTS);
    }
    if (recent.length >= OTP_MAX_PER_HOUR) {
      throw new HttpException('Too many codes requested for this number. Try again later.', HttpStatus.TOO_MANY_REQUESTS);
    }

    const code = generateOtp();
    await this.prisma.phoneOtp.create({
      data: { phone, codeHash: hashOtp(phone, code), expiresAt: new Date(now.getTime() + OTP_TTL_MS) },
    });

    if (!this.env.enabled) {
      if (process.env.NODE_ENV === 'production') {
        throw new ServiceUnavailableException('Phone sign-in is not available right now');
      }
      // Local development: no WhatsApp number, read the code from the log.
      this.logger.warn(`[dev] OTP for ${phone}: ${code}`);
    } else {
      try {
        await this.whatsapp.sendTemplate(chatIdFromE164(phone), {
          name: OTP_TEMPLATE,
          params: [code],
          buttonParam: code,
          lang: whatsappLang(locale),
        });
      } catch (err) {
        this.logger.error(`Could not send the OTP over WhatsApp: ${(err as Error).message}`);
        throw new ServiceUnavailableException('Could not send the code on WhatsApp. Check the number and try again.');
      }
    }
    return { sent: true, expiresInSeconds: OTP_TTL_MS / 1000, resendInSeconds: OTP_RESEND_MS / 1000 };
  }

  /** Consumes a valid code for `phone`, or throws 401. */
  private async consume(phone: string, code: string, now: Date): Promise<void> {
    const otp = await this.prisma.phoneOtp.findFirst({
      where: { phone, consumedAt: null, expiresAt: { gt: now } },
      orderBy: { createdAt: 'desc' },
    });
    if (!otp || otp.attempts >= OTP_MAX_ATTEMPTS) {
      throw new UnauthorizedException('The code is wrong or expired. Request a new one.');
    }
    // Take one attempt atomically before comparing: parallel guesses that all
    // read the same `attempts` cannot get past the cap (a check-then-increment
    // let a burst of concurrent requests try far more than five codes).
    const slot = await this.prisma.phoneOtp.updateMany({
      where: { id: otp.id, consumedAt: null, attempts: { lt: OTP_MAX_ATTEMPTS } },
      data: { attempts: { increment: 1 } },
    });
    if (slot.count !== 1 || !otpMatches(phone, code, otp.codeHash)) {
      throw new UnauthorizedException('The code is wrong or expired. Request a new one.');
    }
    // Conditional update: two concurrent verifies of one code cannot both win.
    const claimed = await this.prisma.phoneOtp.updateMany({
      where: { id: otp.id, consumedAt: null },
      data: { consumedAt: now },
    });
    if (claimed.count !== 1) throw new UnauthorizedException('The code is wrong or expired. Request a new one.');
  }

  async verify(
    phone: string,
    code: string,
    name: string | undefined,
    now = new Date(),
    locale?: string,
    audience: 'customer' | 'business' = 'customer',
  ) {
    await this.consume(phone, code, now);

    let user = await this.prisma.user.findUnique({ where: { loginPhone: phone }, include: { traderProfile: true } });
    let created = false;
    if (!user && audience === 'business') {
      // The code is spent either way; a business account is created on the trader portal.
      throw new NotFoundException('No business account uses this number. Register on the trader portal, or sign in with your email.');
    }
    if (!user) {
      try {
        user = await this.prisma.user.create({
          data: {
            name: name?.trim() || DEFAULT_NAME,
            phone,
            loginPhone: phone,
            loginPhoneVerifiedAt: now,
            locale: normalizeLocale(locale),
            password: await bcrypt.hash(randomBytes(32).toString('hex'), 10),
            role: 'CUSTOMER',
          },
          include: { traderProfile: true },
        });
        created = true;
      } catch (err: any) {
        if (err?.code !== 'P2002') throw err;
        // Created by a concurrent verify of the same phone.
        user = await this.prisma.user.findUnique({ where: { loginPhone: phone }, include: { traderProfile: true } });
      }
    }
    if (!user || !user.isActive || user.traderProfile?.isActive === false || user.anonymizedAt) {
      throw new ForbiddenException('This account is disabled');
    }
    return { ...this.auth.sessionFor(user), isNewUser: created };
  }

  /** A signed-in user (e.g. a trader with an email account) proves a phone to sign in with it from the app. */
  async link(userId: string, phone: string, code: string, now = new Date()) {
    const owner = await this.prisma.user.findUnique({ where: { loginPhone: phone }, select: { id: true } });
    if (owner && owner.id !== userId) {
      throw new ConflictException('This number is already used by another account');
    }
    await this.consume(phone, code, now);
    try {
      await this.prisma.user.update({
        where: { id: userId },
        data: { loginPhone: phone, loginPhoneVerifiedAt: now },
      });
    } catch (err: any) {
      if (err?.code === 'P2002') throw new ConflictException('This number is already used by another account');
      throw err;
    }
    return { linked: true, phone };
  }

  async setLocale(userId: string, locale: string) {
    const value = normalizeLocale(locale);
    await this.prisma.user.update({ where: { id: userId }, data: { locale: value } });
    return { locale: value };
  }
}
