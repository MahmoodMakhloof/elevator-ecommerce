import { DeclaredRole, isDeclaredRole } from './declared-role';
import { BusinessTeamService } from '../business/business-team.service';
import { activeDelegatedMemberships, ownedBusiness } from '../business/member-sessions';
import {
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  Optional,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { randomBytes } from 'crypto';
import { isActable } from '../common/auth/act-session';
import { NEW_CUSTOMER_NAME, PLACEHOLDER_NAMES } from '../users/phone-account';
import { PrismaService } from '../prisma/prisma.service';
import { WhatsAppProvider } from '../whatsapp/providers/whatsapp.provider';
import { WHATSAPP_ENV, WhatsAppEnv } from '../whatsapp/whatsapp.env';
import { AuthService } from './auth.service';
import { normalizeLocale, t } from '../i18n/i18n';
import { countryAllowed, countryCap, otpCapHit, otpCaps, phoneCountry } from '../common/throttle/otp-caps';
import { OtpChannel, OtpChannelName, OtpPurpose, SmsOtpChannel, WhatsAppOtpChannel } from './otp/otp-channel';
import { ReviewLogin, isReviewPhone, maskPhone, readReviewLogin } from './otp/review-login';
import {
  OTP_MAX_ATTEMPTS,
  OTP_MAX_PER_HOUR,
  OTP_RESEND_MS,
  OTP_TTL_MS,
  generateOtp,
  hashOtp,
  otpMatches,
} from './phone-otp.util';
import { track } from '../analytics/track';
import { EmailVerificationService } from './email-verification.service';

/** Approved authentication template (copy-code button). */
export { OTP_TEMPLATE } from './otp/otp-channel';

export interface OtpRequestResult {
  sent: true;
  expiresInSeconds: number;
  resendInSeconds: number;
  /** Where the code actually went (WhatsApp, or SMS when asked for or as the fallback). */
  channel: OtpChannelName;
  /** The client may offer "send by SMS" (after the resend cooldown). */
  smsAvailable: boolean;
}

/**
 * Phone sign-in (any country, E.164): a 6-digit code sent over WhatsApp. Verifying it signs in the
 * account that owns the phone (User.loginPhone), creating a CUSTOMER account
 * the first time. A phone is only ever attached to an account by proving it:
 * legacy `User.phone` values were typed by hand and are never matched.
 */
@Injectable()
export class PhoneAuthService {
  private readonly logger = new Logger(PhoneAuthService.name);
  private readonly whatsappChannel: OtpChannel;
  /** Read once at boot: REVIEW_LOGIN_PHONES + REVIEW_LOGIN_CODE (store review accounts). */
  private readonly reviewLogin: ReviewLogin | null = readReviewLogin();

  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
    whatsapp: WhatsAppProvider,
    @Inject(WHATSAPP_ENV) env: WhatsAppEnv,
    @Optional() private readonly sms?: SmsOtpChannel,
    @Optional() private readonly team?: BusinessTeamService,
    @Optional() private readonly emailVerification?: EmailVerificationService,
  ) {
    this.whatsappChannel = new WhatsAppOtpChannel(whatsapp, env);
    if (this.reviewLogin) {
      this.logger.warn(`Store review sign-in is ON for ${this.reviewLogin.phones.size} number(s) (REVIEW_LOGIN_PHONES).`);
    }
  }

  /** SMS fallback configured (SMS_PROVIDER…). */
  get smsAvailable(): boolean {
    return !!this.sms?.isEnabled();
  }

  /**
   * `phone` is E.164 (the DTO normalises it); `locale` picks the template language.
   * `channel: 'sms'` (the user tapped "send by SMS") skips WhatsApp; otherwise a
   * WhatsApp failure falls back to SMS when it is configured. Same cooldown and
   * hourly cap whichever channel delivers.
   */
  async requestCode(
    phone: string,
    now = new Date(),
    locale?: string | null,
    channel: OtpChannelName = 'whatsapp',
    /** Client address (req.ip behind nginx); per-IP daily cap. Absent for server-side callers. */
    ip?: string | null,
    purpose: OtpPurpose = 'login',
  ): Promise<OtpRequestResult> {
    const review = await this.reviewFor(phone);
    const country = phoneCountry(phone);
    if (!review && !countryAllowed(otpCaps(), country)) {
      this.logger.warn(`OTP refused for an unsupported destination country (${country ?? 'unknown'}): ${maskPhone(phone)}`);
      throw new HttpException(
        { statusCode: HttpStatus.BAD_REQUEST, code: 'OTP_COUNTRY_NOT_SUPPORTED', message: t(locale, 'auth.otp.countryNotSupported') },
        HttpStatus.BAD_REQUEST,
      );
    }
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
    await this.assertOtpDailyCaps(phone, now, locale, { ip: ip ?? null, country });

    if (channel === 'sms' && !this.smsAvailable) {
      throw new ServiceUnavailableException('Sending the code by SMS is not available. Use WhatsApp.');
    }
    const code = review ? this.reviewLogin!.code : generateOtp();
    const row = await this.prisma.phoneOtp.create({
      data: {
        phone,
        codeHash: hashOtp(phone, code),
        expiresAt: new Date(now.getTime() + OTP_TTL_MS),
        requestIp: ip ? String(ip).slice(0, 45) : null,
        country,
      },
    });

    const result = (sentBy: OtpChannelName): OtpRequestResult => ({
      sent: true,
      expiresInSeconds: OTP_TTL_MS / 1000,
      resendInSeconds: OTP_RESEND_MS / 1000,
      channel: sentBy,
      smsAvailable: this.smsAvailable,
    });

    if (review) {
      // Store review account: nothing is sent, the fixed code is what was stored.
      this.logger.warn(`[review-login] code requested for review number ${maskPhone(phone)}`);
      return result(channel);
    }
    let sentBy: OtpChannelName;
    try {
      sentBy = await this.deliver(phone, code, locale, channel, purpose);
    } catch (err) {
      // Never delivered: the code is dead (nobody can have it) and it does not
      // count toward the global/country caps (only deliveredAt rows do).
      if (row?.id) {
        try {
          await this.prisma.phoneOtp.update({ where: { id: row.id }, data: { expiresAt: now } });
        } catch {
          /* best effort: the code was never sent anyway */
        }
      }
      throw err;
    }
    if (row?.id) {
      try {
        await this.prisma.phoneOtp.update({ where: { id: row.id }, data: { deliveredAt: new Date() } });
      } catch (e) {
        this.logger.warn(`Could not mark the OTP delivered: ${(e as Error).message}`);
      }
    }
    return result(sentBy);
  }

  /**
   * Whether `phone` is a store-review number that may use the fixed code.
   * A review number that belongs to a real account other than a plain
   * CUSTOMER (a trader, factory, staff, superadmin) is NEVER honoured: a
   * misconfigured REVIEW_LOGIN_PHONES must not turn a known code into a key to
   * a privileged account. Logged loudly; the number then gets a real code.
   */
  private async reviewFor(phone: string): Promise<boolean> {
    if (!isReviewPhone(this.reviewLogin, phone)) return false;
    const owner = await this.prisma.user.findUnique({
      where: { loginPhone: phone },
      select: { id: true, role: true, isSuperAdmin: true, traderProfile: { select: { id: true } } },
    });
    if (owner && (owner.role !== 'CUSTOMER' || owner.isSuperAdmin || owner.traderProfile)) {
      this.logger.error(
        `[SECURITY][review-login] REVIEW_LOGIN_PHONES contains ${maskPhone(phone)}, which signs in to a ${owner.isSuperAdmin ? 'SUPERADMIN ' : ''}${owner.role} account (${owner.id}). ` +
          'The fixed review code is refused for it and a real code is sent instead. Remove the number from REVIEW_LOGIN_PHONES (docs/OPERATIONS.md).',
      );
      return false;
    }
    return true;
  }

  /** Sends through the asked channel, falling back WhatsApp → SMS. Returns the channel that delivered. */
  private async deliver(phone: string, code: string, locale: string | null | undefined, channel: OtpChannelName, purpose: OtpPurpose = 'login'): Promise<OtpChannelName> {
    const sms = this.sms;
    if (channel === 'sms' && sms) {
      try {
        await sms.send(phone, code, locale, purpose);
        return 'sms';
      } catch (err) {
        this.logger.error(`Could not send the OTP by SMS: ${(err as Error).message}`);
        throw new ServiceUnavailableException('Could not send the code by SMS. Try WhatsApp or try again later.');
      }
    }

    if (!this.whatsappChannel.isEnabled()) {
      if (sms?.isEnabled()) {
        await sms.send(phone, code, locale, purpose).catch((err) => {
          this.logger.error(`Could not send the OTP by SMS: ${(err as Error).message}`);
          throw new ServiceUnavailableException('Could not send the code. Check the number and try again.');
        });
        return 'sms';
      }
      if (process.env.NODE_ENV === 'production') {
        throw new ServiceUnavailableException('Phone sign-in is not available right now');
      }
      // Local development: no WhatsApp number, read the code from the log.
      this.logger.warn(`[dev] OTP for ${phone}: ${code}`);
      return 'whatsapp';
    }

    try {
      await this.whatsappChannel.send(phone, code, locale, purpose);
      return 'whatsapp';
    } catch (err) {
      this.logger.error(`Could not send the OTP over WhatsApp: ${(err as Error).message}`);
      if (sms?.isEnabled()) {
        try {
          await sms.send(phone, code, locale, purpose);
          this.logger.log('OTP delivered by SMS after the WhatsApp failure');
          return 'sms';
        } catch (smsErr) {
          this.logger.error(`SMS fallback failed too: ${(smsErr as Error).message}`);
        }
      }
      throw new ServiceUnavailableException('Could not send the code on WhatsApp. Check the number and try again.');
    }
  }

  /** The person proved the number: accounts opened for them by an admin or the bot become theirs, history included. */
  private async takeOver(user: any, name: string | undefined, now: Date): Promise<void> {
    // A «light» trader (added by an admin, answers by WhatsApp link) signing in with the number's
    // code takes over the SAME account: history, offers and ratings stay. The code proved the
    // phone and the account has no email/password to hijack, so no extra check applies.
    if (user.traderProfile && (user.traderProfile as any).lightAt && !(user.traderProfile as any).lightClaimedAt) {
      await this.prisma.traderProfile
        .update({ where: { id: user.traderProfile.id }, data: { lightClaimedAt: now } })
        .catch((e) => this.logger.warn(`Marking a light trader claimed failed: ${e?.message ?? e}`));
    }
    // A «shadow» customer (opened by an admin for someone who wrote or called) signing in with the
    // number's code takes the SAME account over: requests, offers and notices stay. Only the
    // WhatsApp/SMS code proves ownership of the number; an e-mail account is never merged into it.
    if ((user as any).isShadow && !(user as any).claimedAt) {
      await this.prisma.user
        .update({
          where: { id: user.id },
          data: {
            claimedAt: now,
            loginPhoneVerifiedAt: now,
            ...(name?.trim() && PLACEHOLDER_NAMES.includes(user.name) ? { name: name.trim() } : {}),
          },
        })
        .catch((e) => this.logger.warn(`Marking a shadow customer claimed failed: ${e?.message ?? e}`));
      track('auth.signed_up', { userId: user.id, props: { role: 'CUSTOMER', method: 'PHONE' } });
    }
  }

  /** A session for someone who proved the account's number another way than a typed code (auth/login-link.service.ts). */
  async sessionForProvenNumber(userId: string, now: Date = new Date()) {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, include: { traderProfile: true, serviceProviderProfile: { select: { id: true } } } });
    if (!user || !user.isActive || user.traderProfile?.isActive === false || user.anonymizedAt || !isActable(user.role)) {
      throw new ForbiddenException('This account is disabled');
    }
    await this.takeOver(user, undefined, now);
    return this.auth.sessionFor(user as any);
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
    declaredRole?: DeclaredRole | null,
    /** client=app: a mobile app session (rolling 30-day inactivity, 180-day cap; session-policy.ts). */
    client: 'web' | 'app' = 'web',
  ) {
    await this.consume(phone, code, now);
    const session = (u: Parameters<AuthService['sessionFor']>[0]) => this.auth.sessionFor(u, { app: client === 'app' });
    if (isReviewPhone(this.reviewLogin, phone)) {
      this.logger.warn(`[review-login] signed in with the review code: ${maskPhone(phone)} (audience=${audience})`);
    }

    let user = await this.prisma.user.findUnique({ where: { loginPhone: phone }, include: { traderProfile: true, serviceProviderProfile: { select: { id: true } } } });
    let created = false;
    // Admin two-factor (SEC-11): a phone code must not be a way AROUND the
    // authenticator. An admin who has enabled it signs in with email + password
    // + code on the admin panel only.
    if (user && user.role === 'ADMIN' && user.totpEnabledAt) {
      throw new ForbiddenException('Admin accounts with two-factor sign in with email, password and authenticator code.');
    }
    // A team invite addressed to this number lets a brand-new person in: the
    // account is a plain CUSTOMER and acts for the business through its membership.
    const hasInvite =
      !user && audience === 'business' && !!this.team
        ? (await this.prisma.businessMember.count({ where: { invitedPhone: phone, status: 'INVITED' } })) > 0
        : false;
    if (!user && audience === 'business' && !hasInvite) {
      // The code is spent either way; a business account is created on the trader portal.
      throw new NotFoundException('No business account uses this number. Register on the trader portal, or sign in with your email.');
    }
    if (!user) {
      try {
        user = await this.prisma.user.create({
          data: {
            // The apps ask for it right after; until then nobody is greeted by this one (realName).
            name: name?.trim() || NEW_CUSTOMER_NAME[normalizeLocale(locale) === 'en' ? 'en' : 'ar'],
            phone,
            loginPhone: phone,
            loginPhoneVerifiedAt: now,
            locale: normalizeLocale(locale),
            password: await bcrypt.hash(randomBytes(32).toString('hex'), 10),
            role: 'CUSTOMER',
            // Self-declared at sign-up (new accounts only; an existing account keeps its own).
            ...(isDeclaredRole(declaredRole) ? { declaredRole } : {}),
          },
          include: { traderProfile: true, serviceProviderProfile: { select: { id: true } } },
        });
        created = true;
        track('auth.signed_up', { userId: user.id, props: { role: 'CUSTOMER', method: 'PHONE' } });
      } catch (err: any) {
        if (err?.code !== 'P2002') throw err;
        // Created by a concurrent verify of the same phone.
        user = await this.prisma.user.findUnique({ where: { loginPhone: phone }, include: { traderProfile: true, serviceProviderProfile: { select: { id: true } } } });
      }
    }
    if (!user || !user.isActive || user.traderProfile?.isActive === false || user.anonymizedAt) {
      throw new ForbiddenException('This account is disabled');
    }
    await this.takeOver(user, name, now);
    // The code proved this number: bind (and activate) team invites addressed to it.
    if (this.team) {
      await this.team.bindInvites(user.id, phone).catch((e) => this.logger.warn(`Binding team invites failed: ${e?.message ?? e}`));
    }
    if (audience !== 'business') return { ...session(user as any), isNewUser: created };

    // Business app / trader portal: the owner of a business, or an ACTIVE
    // delegated member (SALES / ACCOUNTS) of one. A member's account stays a
    // plain CUSTOMER: the session says which business it acts for and with
    // which role; BusinessGuard re-reads the role from the database on every
    // request, so owner-only actions stay closed and a removal locks them out.
    const owns = !!user.traderProfile && (user.role === 'TRADER' || user.role === 'CABIN_MANUFACTURER');
    if (owns) {
      const business = ownedBusiness(user.traderProfile as any);
      return { ...session(user as any), isNewUser: created, business, memberships: [business] };
    }
    const memberships = await activeDelegatedMemberships(this.prisma as any, user.id);
    if (!memberships.length) {
      // `accountKind` lets the apps show the right explanation: a verified
      // technician/company (service provider) uses the customer app's provider
      // area; anyone else is a customer account.
      const provider = !!(user as any).serviceProviderProfile?.id || (!!(user as any).proType && !!(user as any).proVerifiedAt);
      throw new ForbiddenException({
        statusCode: HttpStatus.FORBIDDEN,
        code: 'NO_BUSINESS_ACCESS',
        accountKind: provider ? 'PROVIDER' : 'CUSTOMER',
        message: t(locale ?? user.locale, 'auth.business.noAccess'),
      });
    }
    return { ...session(user as any), isNewUser: created, business: memberships[0], memberships };
  }

  /**
   * Spends a valid code for `phone` without signing anybody in: re-confirming
   * a sensitive action (account deletion) or proving a number before a
   * partner application. Throws 401 like verify.
   */
  async confirmCode(phone: string, code: string, now = new Date()): Promise<void> {
    await this.consume(phone, code, now);
    if (isReviewPhone(this.reviewLogin, phone)) {
      this.logger.warn(`[review-login] review code used to confirm an action: ${maskPhone(phone)}`);
    }
  }

  /** A signed-in user (e.g. a trader with an email account) proves a phone to sign in with it from the app. */
  async link(userId: string, phone: string, code: string, now = new Date(), locale?: string | null) {
    // Security audit 2026-12-07 (pre-account takeover): an email-registered
    // account must prove its address before a phone can sign in to it.
    if (this.emailVerification) await this.emailVerification.assertMayLinkPhone(userId, locale);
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
    if (this.emailVerification) void this.emailVerification.notifySignInMethods(userId, 'PHONE_LINKED');
    return { linked: true, phone };
  }

  /**
   * MARKET-CORE: daily caps per phone, per client IP, per destination country
   * and global (WhatsApp cost protection; env in common/throttle/otp-caps.ts).
   * Country and global count DELIVERED codes only and skip known numbers.
   * Throws 429 with a message in the caller's language.
   */
  private async assertOtpDailyCaps(
    phone: string,
    now: Date,
    locale: string | null | undefined,
    ctx: { ip: string | null; country: string | null },
  ): Promise<void> {
    const caps = otpCaps();
    const perCountry = countryCap(caps, ctx.country);
    if (!caps.perPhonePerDay && !caps.globalPerDay && !caps.perIpPerDay && !perCountry) return;
    const since = new Date(now.getTime() - 86_400_000);
    // A number that already signs in to an account is exempt from the global
    // and country caps (they only stop new-number abuse).
    const known = !!(await this.prisma.user.findUnique({ where: { loginPhone: phone }, select: { id: true } }));
    const delivered = { deliveredAt: { not: null, gte: since } };
    const [phoneCount, ipCount, countryCount, globalCount] = await Promise.all([
      caps.perPhonePerDay ? this.prisma.phoneOtp.count({ where: { phone, createdAt: { gte: since } } }) : 0,
      caps.perIpPerDay && ctx.ip ? this.prisma.phoneOtp.count({ where: { requestIp: String(ctx.ip).slice(0, 45), createdAt: { gte: since } } }) : 0,
      !known && perCountry && ctx.country ? this.prisma.phoneOtp.count({ where: { country: ctx.country, ...delivered } }) : 0,
      !known && caps.globalPerDay ? this.prisma.phoneOtp.count({ where: delivered }) : 0,
    ]);
    const hit = otpCapHit({ phone: phoneCount, ip: ipCount, country: countryCount, global: globalCount }, caps, { known, country: ctx.country });
    if (!hit) return;
    if (hit === 'GLOBAL') this.logger.error(`Global OTP daily cap reached (${globalCount}/${caps.globalPerDay} delivered); sign-in paused for NEW numbers`);
    if (hit === 'COUNTRY') this.logger.error(`OTP daily cap for ${ctx.country} reached (${countryCount}/${perCountry} delivered); paused for new numbers there`);
    if (hit === 'IP') this.logger.warn(`OTP daily cap for one client address reached (${ipCount}/${caps.perIpPerDay})`);
    const key = ({
      PHONE: ['OTP_PHONE_DAILY_CAP', 'auth.otp.phoneDailyCap'],
      IP: ['OTP_IP_DAILY_CAP', 'auth.otp.ipDailyCap'],
      COUNTRY: ['OTP_COUNTRY_DAILY_CAP', 'auth.otp.globalDailyCap'],
      GLOBAL: ['OTP_GLOBAL_DAILY_CAP', 'auth.otp.globalDailyCap'],
    } as const)[hit];
    throw new HttpException(
      { statusCode: HttpStatus.TOO_MANY_REQUESTS, code: key[0], message: t(locale, key[1]) },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }

  async setLocale(userId: string, locale: string) {
    const value = normalizeLocale(locale);
    await this.prisma.user.update({ where: { id: userId }, data: { locale: value } });
    return { locale: value };
  }
}
