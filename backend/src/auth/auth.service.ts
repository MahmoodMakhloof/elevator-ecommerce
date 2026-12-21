import {
  Injectable,
  Logger,
  Optional,
  UnauthorizedException,
  ConflictException,
  NotFoundException,
  BadRequestException,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { createHash, randomUUID, timingSafeEqual } from 'crypto';
import { ACT_SCOPE, ACT_SESSION_TTL_S } from '../common/auth/act-session';
import { PrismaService } from '../prisma/prisma.service';
import { RegisterDto } from './dto/register.dto';
import { RegisterTraderDto } from './dto/register-trader.dto';
import { LoginDto } from './dto/login.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { MailService } from '../common/mail/mail.service';
import { emailChangedEmail, passwordResetEmail } from './password-reset.email';
import { LoginLockoutService } from './login-lockout.service';
import { SAFE_USER_SELECT } from '../common/safe-user.select';
import { track } from '../analytics/track';
import { BCRYPT_COST } from '../common/auth/password-policy';
import { ADMIN_TOKEN_TTL, APP_TOKEN_TTL, isAdminRole } from '../common/auth/session-policy';
import { EmailVerificationService, phoneLinkedAfterSignup } from './email-verification.service';
import { TotpChallengeResult, TotpService } from './totp/totp.service';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
    private mail: MailService,
    private lockout: LoginLockoutService,
    // Optional so unit tests that build AuthService alone keep working.
    @Optional() private emailVerification?: EmailVerificationService,
    // Optional for the same reason: admin two-factor (SEC-11) is a no-op without it.
    @Optional() private totp?: TotpService,
  ) {}

  async register(dto: RegisterDto) {
    const hashedPassword = await bcrypt.hash(dto.password, BCRYPT_COST);

    try {
      const user = await this.prisma.user.create({
        data: {
          email: dto.email,
          password: hashedPassword,
          name: dto.name,
          phone: dto.phone,
          role: 'CUSTOMER',
        },
      });
      track('auth.signed_up', { userId: user.id, props: { role: 'CUSTOMER', method: 'EMAIL' } });
      // Security audit 2026-12-07: the address is unproven until the emailed
      // code is entered (linking a sign-in phone waits for it).
      if (this.emailVerification) void this.emailVerification.sendQuietly(user.id);

      const { password, ...userResult } = user;
      return {
        user: {
          id: userResult.id,
          email: userResult.email,
          name: userResult.name,
          phone: userResult.phone,
          role: userResult.role,
          createdAt: userResult.createdAt,
          updatedAt: userResult.updatedAt,
          isActive: userResult.isActive,
          emailVerifiedAt: userResult.emailVerifiedAt ?? null,
        },
        token: this.generateToken(user.id, user.email, user.role, user.tokenVersion ?? 0),
      };
    } catch (error: any) {
      if (error?.code === 'P2002') {
        // Distinguish the violated unique constraint — reporting a slug
        // collision as an email conflict sends the user down the wrong path.
        const target = String(error?.meta?.target ?? '');
        if (target.includes('companySlug')) {
          throw new ConflictException(
            'A company with a similar name already exists — please retry or adjust the company name'
          );
        }
        throw new ConflictException('User with this email already exists');
      }
      throw error;
    }
  }

  async registerTrader(dto: RegisterTraderDto) {
    const hashedPassword = await bcrypt.hash(dto.password, BCRYPT_COST);

    // Generate company slug
    // Handle Arabic text by using timestamp for Arabic company names
    const isArabic = /[\u0600-\u06FF]/.test(dto.companyName);

    let companySlug: string;
    if (isArabic) {
      // For Arabic text, use timestamp + random to ensure uniqueness
      companySlug = `company-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    } else {
      companySlug = dto.companyName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');
    }

    // Check if slug exists
    const existingSlug = await this.prisma.traderProfile.findUnique({
      where: { companySlug },
    });

    const finalSlug = existingSlug
      ? `${companySlug}-${Date.now()}`
      : companySlug;

    try {
      const user = await this.prisma.user.create({
        data: {
          email: dto.email,
          password: hashedPassword,
          name: dto.name,
          phone: dto.phone,
          role: 'TRADER',
          // Created by an admin, who vouches for the address (not self sign-up).
          emailVerifiedAt: new Date(),
          traderProfile: {
            create: {
              companyName: dto.companyName,
              companySlug: finalSlug,
              description: dto.description,
              commercialRecord: dto.commercialRecord,
              taxId: dto.taxId,
              phone: dto.phone,
              address: dto.address,
              city: dto.city,
              governorate: dto.governorate,
              countryCode: dto.countryCode ?? 'EG',
            },
          },
        },
        include: {
          traderProfile: true,
        },
      });
      track('auth.signed_up', { userId: user.id, countryCode: dto.countryCode ?? 'EG', props: { role: 'TRADER', method: 'EMAIL' } });

      const { password, ...userResult } = user;
      return {
        user: {
          id: userResult.id,
          email: userResult.email,
          name: userResult.name,
          phone: userResult.phone,
          role: userResult.role,
          createdAt: userResult.createdAt,
          updatedAt: userResult.updatedAt,
          isActive: userResult.isActive,
        },
        traderProfile: userResult.traderProfile,
        token: this.generateToken(user.id, user.email, user.role, user.tokenVersion ?? 0),
      };
    } catch (error: any) {
      if (error?.code === 'P2002') {
        // Distinguish the violated unique constraint — reporting a slug
        // collision as an email conflict sends the user down the wrong path.
        const target = String(error?.meta?.target ?? '');
        if (target.includes('companySlug')) {
          throw new ConflictException(
            'A company with a similar name already exists — please retry or adjust the company name'
          );
        }
        throw new ConflictException('User with this email already exists');
      }
      throw error;
    }
  }

  async registerCabinManufacturer(dto: RegisterTraderDto) {
    const hashedPassword = await bcrypt.hash(dto.password, BCRYPT_COST);

    // Generate company slug (Arabic-safe, mirrors registerTrader)
    const isArabic = /[\u0600-\u06FF]/.test(dto.companyName);
    let companySlug: string;
    if (isArabic) {
      companySlug = `cabin-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    } else {
      companySlug = dto.companyName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');
    }

    const existingSlug = await this.prisma.traderProfile.findUnique({
      where: { companySlug },
    });
    const finalSlug = existingSlug ? `${companySlug}-${Date.now()}` : companySlug;

    try {
      const user = await this.prisma.user.create({
        data: {
          email: dto.email,
          password: hashedPassword,
          name: dto.name,
          phone: dto.phone,
          role: 'CABIN_MANUFACTURER',
          // Created by an admin, who vouches for the address (not self sign-up).
          emailVerifiedAt: new Date(),
          traderProfile: {
            create: {
              companyName: dto.companyName,
              companySlug: finalSlug,
              description: dto.description,
              commercialRecord: dto.commercialRecord,
              taxId: dto.taxId,
              phone: dto.phone,
              address: dto.address,
              city: dto.city,
              governorate: dto.governorate,
              countryCode: dto.countryCode ?? 'EG',
              isCabinManufacturer: true,
              isSupplier: false,
            },
          },
        },
        include: {
          traderProfile: true,
        },
      });
      track('auth.signed_up', { userId: user.id, countryCode: dto.countryCode ?? 'EG', props: { role: 'CABIN_MANUFACTURER', method: 'EMAIL' } });

      const { password, ...userResult } = user;
      return {
        user: {
          id: userResult.id,
          email: userResult.email,
          name: userResult.name,
          phone: userResult.phone,
          role: userResult.role,
          createdAt: userResult.createdAt,
          updatedAt: userResult.updatedAt,
          isActive: userResult.isActive,
        },
        traderProfile: userResult.traderProfile,
        token: this.generateToken(user.id, user.email, user.role, user.tokenVersion ?? 0),
      };
    } catch (error: any) {
      if (error?.code === 'P2002') {
        // Distinguish the violated unique constraint — reporting a slug
        // collision as an email conflict sends the user down the wrong path.
        const target = String(error?.meta?.target ?? '');
        if (target.includes('companySlug')) {
          throw new ConflictException(
            'A company with a similar name already exists — please retry or adjust the company name'
          );
        }
        throw new ConflictException('User with this email already exists');
      }
      throw error;
    }
  }

  // Precomputed bcrypt hash used only to keep login timing constant for missing
  // or inactive accounts. It never matches a real password.
  private static readonly DUMMY_PASSWORD_HASH =
    '$2b$10$abcdefghijklmnopqrstuvwxycXWZ6XWZ6XWZ6XWZ6XWZ6XWZ6XWZ6XW';

  async login(dto: LoginDto, clientIp?: string) {
    // Per-account lockout (the IP throttle alone lets a botnet spread guesses
    // for one email across many addresses). Checked before any DB or bcrypt
    // work, and applied to unknown emails too, so it is not an oracle.
    if (await this.lockout.isLocked(dto.email, clientIp)) {
      throw new HttpException(
        'Too many failed login attempts. Please try again later.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
      include: {
        traderProfile: true,
      },
    });

    // trustStatus BLOCKED is deliberately NOT a login gate. A trust-blocked
    // customer keeps account access — order history, support, appeals — and is
    // refused at order placement instead, with a 403 explaining what to do
    // (orders.service.ts). jwt.strategy.ts skips the same check for the same
    // reason. Blocking here contradicted both, and answered "Invalid
    // credentials", which pointed them at the one thing that was not wrong.
    // A supplier/factory whose profile an admin deactivated is refused here
    // too — JwtStrategy would 401 every request after login anyway.
    const isDisabled =
      !user || !user.isActive || user.traderProfile?.isActive === false;
    const passwordHash = isDisabled ? AuthService.DUMMY_PASSWORD_HASH : user.password;

    // Always run bcrypt.compare so timing is similar whether the user exists.
    const isPasswordValid = await bcrypt.compare(dto.password, passwordHash);

    if (isDisabled || !isPasswordValid) {
      await this.lockout.recordFailure(dto.email, clientIp);
      throw new UnauthorizedException('Invalid credentials');
    }

    // Admin two-factor (SEC-11): a correct password is only the FIRST step. No
    // session yet — a short-lived signed challenge to exchange, with a code, at
    // POST /auth/login/totp. The failure counters are deliberately NOT reset
    // here (the password alone must not wipe the record of wrong codes); the
    // second step resets them on success.
    if (user.role === 'ADMIN' && user.totpEnabledAt && this.totp) {
      return this.totp.issueChallenge(user);
    }

    await this.lockout.reset(dto.email, clientIp);

    return this.sessionResponse(user, { app: dto.client === 'app' });
  }

  /** Second login step for an admin with two-factor: challenge + code (or recovery code) → session. */
  async loginWithTotp(
    input: { challengeToken: string; code?: string; recoveryCode?: string; client?: 'web' | 'app' },
    clientIp?: string,
  ) {
    if (!this.totp) throw new UnauthorizedException('Invalid credentials');
    const user = await this.totp.completeLogin(input, clientIp);
    return this.sessionResponse(user, { app: input.client === 'app' });
  }

  /** A fresh session for an already-authenticated user (e.g. after tokenVersion was bumped by enrolling two-factor). */
  async reissueSession(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedException();
    return this.generateToken(user.id, user.email, user.role, user.tokenVersion ?? 0);
  }

  private sessionResponse(user: any, opts: { app?: boolean }) {
    const { password, ...userResult } = user;
    return {
      user: {
        id: userResult.id,
        email: userResult.email,
        name: userResult.name,
        phone: userResult.phone,
        role: userResult.role,
        createdAt: userResult.createdAt,
        updatedAt: userResult.updatedAt,
        isActive: userResult.isActive,
        emailVerifiedAt: userResult.emailVerifiedAt ?? null,
      },
      traderProfile: userResult.traderProfile,
      token: this.generateToken(user.id, user.email, user.role, user.tokenVersion, opts),
    };
  }

  async getCurrentUser(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        emailVerifiedAt: true,
        phone: true,
        loginPhone: true,
        locale: true,
        countryCode: true,
        proType: true,
        proCompanyName: true,
        proVerifiedAt: true,
        // What the person said they are at sign-up (TECHNICIAN | COMPANY | OWNER; unverified).
        declaredRole: true,
        role: true,
        createdAt: true,
        updatedAt: true,
        isActive: true,
        // The admin panel hides its destructive screens on this; without it
        // the danger zone would be visible to every admin.
        isSuperAdmin: true,
        // Admin two-factor (SEC-11): the panel routes an unenrolled admin to the setup page.
        totpEnabledAt: true,
        // PROVIDERS: the business app opens «خدمات» mode for providers.
        serviceProviderProfile: { select: { id: true } },
      },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    const { serviceProviderProfile, ...rest } = user;
    return { ...rest, serviceProviderId: serviceProviderProfile?.id ?? null };
  }

  /**
   * PATCH /auth/me. Returns the safe user shape plus, when the email changed,
   * a replacement session token (the change bumps tokenVersion, revoking every
   * existing session — including the caller's).
   */
  async updateUser(userId: string, dto: UpdateUserDto) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    const updateData: any = {};
    let emailChanged = false;
    if (dto.name !== undefined) updateData.name = dto.name;
    if (dto.email !== undefined && dto.email !== user.email) {
      // Changing the login email is an account-takeover primitive for anyone
      // holding a stolen session, so it needs the password. 400 (not 401) so
      // the front-ends do not read it as an expired session.
      if (!dto.currentPassword) {
        throw new BadRequestException('Current password is required to change the email address');
      }
      const isPasswordValid = await bcrypt.compare(dto.currentPassword, user.password);
      if (!isPasswordValid) {
        throw new BadRequestException('Current password is incorrect');
      }

      // Check if email is already taken
      const existingUser = await this.prisma.user.findUnique({
        where: { email: dto.email },
      });
      if (existingUser && existingUser.id !== userId) {
        throw new ConflictException('Email already in use');
      }
      updateData.email = dto.email;
      updateData.tokenVersion = { increment: 1 };
      // The new address is unproven until its emailed code is entered.
      updateData.emailVerifiedAt = null;
      emailChanged = true;
    }
    if (dto.phone !== undefined) updateData.phone = dto.phone;
    // Self-declared, unverified (null clears it): TECHNICIAN | COMPANY | OWNER.
    if (dto.declaredRole !== undefined) updateData.declaredRole = dto.declaredRole;

    const updatedUser = await this.prisma.user.update({
      where: { id: userId },
      data: updateData,
      select: { ...SAFE_USER_SELECT, tokenVersion: true, declaredRole: true },
    });

    const { tokenVersion, ...safeUser } = updatedUser;

    if (!emailChanged) {
      return { user: safeUser };
    }

    if (this.emailVerification) void this.emailVerification.sendQuietly(userId);

    // Warn the previous address. Fire-and-forget: MailService never throws,
    // and a missing SMTP config must not fail the profile update.
    if (this.mail.isConfigured) {
      const { subject, html } = emailChangedEmail({ name: user.name, newEmail: safeUser.email });
      void this.mail
        .send({ to: user.email, subject, html })
        .then((result) => {
          if (!result.sent) {
            this.logger.error(
              `Email-change notice for user ${user.id} could not be delivered: ${result.reason}`,
            );
          }
        })
        .catch(() => undefined);
    }

    return {
      user: safeUser,
      token: this.generateToken(safeUser.id, safeUser.email, safeUser.role, tokenVersion),
    };
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    const isPasswordValid = await bcrypt.compare(dto.currentPassword, user.password);

    if (!isPasswordValid) {
      throw new UnauthorizedException('Current password is incorrect');
    }

    const hashedPassword = await bcrypt.hash(dto.newPassword, BCRYPT_COST);

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: {
        password: hashedPassword,
        tokenVersion: { increment: 1 },
        // A reset link issued before the change must not outlive it.
        passwordResetToken: null,
        passwordResetExpires: null,
      },
    });

    return {
      message: 'Password changed successfully',
      token: this.generateToken(updated.id, updated.email, updated.role, updated.tokenVersion),
    };
  }

  private hashResetToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  async forgotPassword(dto: ForgotPasswordDto) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });

    // Always return the same message so the endpoint does not leak whether the
    // email is registered.
    if (!user) {
      return {
        message: 'If an account exists, a password reset link has been sent.',
      };
    }

    const token = randomUUID();
    const tokenHash = this.hashResetToken(token);
    const ttlMinutes = 60;
    const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000);

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        passwordResetToken: tokenHash,
        passwordResetExpires: expiresAt,
      },
    });

    // Deliver the link. Only the hash is stored, so this mail is the single
    // path by which the raw token ever reaches the account owner — without it
    // the reset flow is dead, which is how it shipped before MailService.
    const { subject, html } = passwordResetEmail({
      name: user.name,
      role: user.role,
      rawToken: token,
      expiresInMinutes: ttlMinutes,
    });
    // Not awaited: an SMTP round-trip only happens for real accounts, so
    // waiting on it would make response time an account-existence oracle.
    void this.mail
      .send({ to: user.email, subject, html })
      .then((result) => {
        if (!result.sent) {
          // Logged, never surfaced: the response must stay identical whether
          // the account exists and whether delivery worked.
          this.logger.error(
            `Password reset requested for user ${user.id} but the email could not be delivered: ${result.reason}`,
          );
        }
      })
      .catch((err) =>
        this.logger.error(`Password reset email for user ${user.id} failed: ${err?.message ?? err}`),
      );

    return {
      message: 'If an account exists, a password reset link has been sent.',
    };
  }

  async resetPassword(dto: ResetPasswordDto) {
    const tokenHash = this.hashResetToken(dto.token);
    const hashedPassword = await bcrypt.hash(dto.newPassword, BCRYPT_COST);
    const now = new Date();

    const user = await this.prisma.user.findFirst({
      where: { passwordResetToken: tokenHash, passwordResetExpires: { gt: now } },
      select: { id: true, createdAt: true, emailVerifiedAt: true, loginPhone: true, loginPhoneVerifiedAt: true },
    });
    if (!user) {
      throw new BadRequestException('Invalid or expired reset token');
    }

    // Security audit 2026-12-07 (pre-account takeover): if the address was
    // never verified, whoever registered it may have linked their own phone
    // before the real owner showed up. The reset link proves the mailbox, so
    // the owner wins: a phone linked after sign-up is removed (bumping
    // tokenVersion signs everyone out), and the address counts as verified.
    const dropPhone = !user.emailVerifiedAt && phoneLinkedAfterSignup(user);

    // Single use, atomically: the token match, the expiry check and the
    // clearing happen in one UPDATE, so two concurrent requests with the same
    // link cannot both succeed.
    const { count } = await this.prisma.user.updateMany({
      where: {
        id: user.id,
        passwordResetToken: tokenHash,
        passwordResetExpires: { gt: now },
      },
      data: {
        password: hashedPassword,
        tokenVersion: { increment: 1 },
        passwordResetToken: null,
        passwordResetExpires: null,
        ...(user.emailVerifiedAt ? {} : { emailVerifiedAt: now }),
        ...(dropPhone ? { loginPhone: null, loginPhoneVerifiedAt: null } : {}),
      },
    });

    if (count !== 1) {
      throw new BadRequestException('Invalid or expired reset token');
    }
    if (dropPhone) {
      this.logger.warn(`[security] password reset on an unverified email: removed the sign-in phone linked to user ${user.id}`);
    }
    if (this.emailVerification) void this.emailVerification.notifySignInMethods(user.id, 'PASSWORD_RESET', { phoneRemoved: dropPhone });

    return { message: 'Password reset successfully. Please log in.' };
  }

  /**
   * Logout: if the caller presents a still-valid token, bump tokenVersion so
   * the token (and every other session of this user) stops working server-side
   * instead of only losing its cookie. Invalid/expired tokens are ignored.
   */
  async revokeSessions(token: string | null | undefined): Promise<void> {
    if (!token) return;
    let payload: any;
    try {
      payload = this.jwtService.verify(token);
    } catch {
      return;
    }
    if (!payload?.sub) return;
    // Scoped tokens (Cabin Studio WebView, cabin/studio-session.ts) never
    // revoke the user's real sessions; the cookie is still cleared.
    if (payload.scope) return;
    await this.prisma.user.updateMany({
      where: { id: payload.sub, tokenVersion: payload.tokenVersion ?? 0 },
      data: { tokenVersion: { increment: 1 } },
    });
  }

  /** The sign-in response every login path returns: the public user fields and a session token. */
  sessionFor(user: {
    id: string;
    email: string | null;
    emailVerifiedAt?: Date | null;
    name: string;
    phone: string | null;
    loginPhone?: string | null;
    locale?: string;
    countryCode?: string | null;
    proType?: string | null;
    proCompanyName?: string | null;
    proVerifiedAt?: Date | null;
    declaredRole?: string | null;
    role: string;
    createdAt: Date;
    updatedAt: Date;
    isActive: boolean;
    tokenVersion: number;
    traderProfile?: unknown;
    serviceProviderProfile?: { id: string } | null;
  }, opts: { app?: boolean } = {}) {
    return {
      user: {
        id: user.id,
        email: user.email,
        emailVerifiedAt: user.emailVerifiedAt ?? null,
        name: user.name,
        phone: user.phone,
        loginPhone: user.loginPhone ?? null,
        locale: user.locale ?? 'ar',
        countryCode: user.countryCode ?? null,
        proType: user.proType ?? null,
        proCompanyName: user.proCompanyName ?? null,
        // PROVIDERS: business-app «خدمات» mode (a verified pro, with or without a provider profile yet).
        proVerifiedAt: user.proVerifiedAt ?? null,
        serviceProviderId: user.serviceProviderProfile?.id ?? null,
        // The role home follows it (v11): sent with the session so the app needs no extra /auth/me.
        ...(user.declaredRole !== undefined ? { declaredRole: user.declaredRole } : {}),
        role: user.role,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
        isActive: user.isActive,
      },
      traderProfile: user.traderProfile ?? null,
      token: this.generateToken(user.id, user.email, user.role, user.tokenVersion ?? 0, opts),
    };
  }

  /** An admin's short session as a customer / trader (common/auth/act-session.ts). Never renewed. */
  actToken(target: { id: string; email: string | null; role: string; tokenVersion: number }, admin: { id: string; tokenVersion: number }): string {
    return this.jwtService.sign(
      {
        sub: target.id,
        email: target.email,
        role: target.role,
        tokenVersion: target.tokenVersion ?? 0,
        oiat: Math.floor(Date.now() / 1000),
        cls: 'web',
        scope: ACT_SCOPE,
        act: admin.id,
        actTv: admin.tokenVersion ?? 0,
      },
      { expiresIn: ACT_SESSION_TTL_S },
    );
  }

  private generateToken(userId: string, email: string | null, role: string, tokenVersion: number, opts: { app?: boolean } = {}) {
    // oiat = original issued-at (seconds). SessionRefreshInterceptor carries
    // it through renewals and stops renewing past the absolute session cap.
    // cls = session class (security audit 2026-12-07, see session-policy.ts):
    // 'app' = mobile app (rolling 30-day inactivity, 180-day absolute),
    // 'web' = browser cookie (30-day absolute).
    const payload = { sub: userId, email, role, tokenVersion, oiat: Math.floor(Date.now() / 1000), cls: opts.app ? 'app' : 'web' };
    // SEC-4: ADMIN tokens live 12 hours (web and app alike) and are never renewed.
    if (isAdminRole(role)) return this.jwtService.sign(payload, { expiresIn: ADMIN_TOKEN_TTL });
    return opts.app ? this.jwtService.sign(payload, { expiresIn: APP_TOKEN_TTL }) : this.jwtService.sign(payload);
  }
}

