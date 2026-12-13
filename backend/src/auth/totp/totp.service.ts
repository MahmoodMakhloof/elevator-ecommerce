import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { createHmac, randomBytes, randomUUID } from 'crypto';
import * as QRCode from 'qrcode';
import { PrismaService } from '../../prisma/prisma.service';
import { LoginLockoutService } from '../login-lockout.service';
import { ActivityLogsService } from '../../activity-logs/activity-logs.service';
import { readRegistryBoolean } from '../../settings/settings-reader';
import { ADMIN_TOTP_REQUIRED_KEY } from './admin-totp-enforcement.guard';
import { TotpAttemptsService } from './totp-attempts.service';
import { checkTotp, generateTotpSecret, totpUri } from './totp-codec';
import {
  decryptTotpSecret,
  encryptTotpSecret,
  hashRecoveryCode,
  readTotpKey,
  requireTotpKey,
} from './totp-crypto';

export const TOTP_ISSUER = 'Montra Admin';
export const RECOVERY_CODE_COUNT = 10;
export const CHALLENGE_TTL_SECONDS = 5 * 60;
const CHALLENGE_TYPE = 'admin-totp-challenge';

/** What POST /auth/login returns instead of a session when the admin has two-factor on. */
export interface TotpChallengeResult {
  requiresTotp: true;
  challengeToken: string;
  expiresInSeconds: number;
}

export interface ChallengeClaims {
  userId: string;
  challengeId: string;
  email: string;
}

/** 10 random 10-character codes from an unambiguous alphabet, shown as XXXXX-XXXXX. */
const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function generateRecoveryCodes(count = RECOVERY_CODE_COUNT): string[] {
  const codes: string[] = [];
  while (codes.length < count) {
    const bytes = randomBytes(10);
    let raw = '';
    for (let i = 0; i < 10; i += 1) raw += RECOVERY_ALPHABET[bytes[i] % RECOVERY_ALPHABET.length];
    const code = `${raw.slice(0, 5)}-${raw.slice(5)}`;
    if (!codes.includes(code)) codes.push(code);
  }
  return codes;
}

@Injectable()
export class TotpService {
  private readonly logger = new Logger(TotpService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly attempts: TotpAttemptsService,
    private readonly lockout: LoginLockoutService,
    private readonly activityLogs: ActivityLogsService,
  ) {}

  // ── status ────────────────────────────────────────────────────────────────

  async status(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { totpEnabledAt: true, totpSecret: true },
    });
    if (!user) throw new UnauthorizedException();
    const remaining = user.totpEnabledAt
      ? await this.prisma.totpRecoveryCode.count({ where: { userId, usedAt: null } })
      : 0;
    return {
      enabled: !!user.totpEnabledAt,
      enabledAt: user.totpEnabledAt,
      pendingEnrollment: !user.totpEnabledAt && !!user.totpSecret,
      recoveryCodesRemaining: remaining,
      required: await readRegistryBoolean(this.prisma, ADMIN_TOTP_REQUIRED_KEY),
      // false => enrolment is impossible until ops sets TOTP_ENCRYPTION_KEY
      keyConfigured: !!readTotpKey(),
    };
  }

  // ── enrolment ─────────────────────────────────────────────────────────────

  /** Start (or restart) enrolment: stores an encrypted PENDING secret and returns what the authenticator needs. */
  async beginEnrollment(userId: string) {
    const key = requireTotpKey(); // refuse before touching anything
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, role: true, totpEnabledAt: true },
    });
    if (!user || user.role !== 'ADMIN') throw new ForbiddenException('Two-factor is for admin accounts');
    if (user.totpEnabledAt) {
      throw new ConflictException({
        error: 'TOTP_ALREADY_ENABLED',
        message: 'Two-factor is already enabled. Disable it first to enrol a new device.',
      });
    }

    const secret = generateTotpSecret();
    await this.prisma.user.update({
      where: { id: userId },
      data: { totpSecret: encryptTotpSecret(secret, key), totpLastStep: null },
    });
    const otpauthUrl = totpUri(secret, user.email ?? user.id, TOTP_ISSUER);
    const qrDataUrl = await QRCode.toDataURL(otpauthUrl, { margin: 1, width: 240 });
    return { secret, otpauthUrl, qrDataUrl, issuer: TOTP_ISSUER };
  }

  /**
   * Prove the authenticator with a first code, switch two-factor on and mint
   * the recovery codes (returned ONCE; only their keyed hashes are stored).
   * Bumps tokenVersion: every other session of this admin ends, the caller is
   * handed a fresh cookie by the controller.
   */
  async confirmEnrollment(userId: string, code: string, now = new Date()) {
    const key = requireTotpKey();
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.role !== 'ADMIN') throw new ForbiddenException('Two-factor is for admin accounts');
    if (user.totpEnabledAt) {
      throw new ConflictException({ error: 'TOTP_ALREADY_ENABLED', message: 'Two-factor is already enabled.' });
    }
    if (!user.totpSecret) {
      throw new BadRequestException({ error: 'TOTP_NOT_STARTED', message: 'Start enrolment first.' });
    }
    const step = checkTotp(code, decryptTotpSecret(user.totpSecret, key), now.getTime());
    if (step === null) {
      throw new BadRequestException({ error: 'TOTP_CODE_INVALID', message: 'The code is wrong or expired.' });
    }

    const recoveryCodes = generateRecoveryCodes();
    await this.prisma.$transaction([
      this.prisma.totpRecoveryCode.deleteMany({ where: { userId } }),
      this.prisma.totpRecoveryCode.createMany({
        data: recoveryCodes.map((c) => ({ userId, codeHash: hashRecoveryCode(c, key) })),
      }),
      this.prisma.user.update({
        where: { id: userId },
        data: { totpEnabledAt: now, totpLastStep: step, tokenVersion: { increment: 1 } },
      }),
    ]);
    await this.audit(userId, userId, 'totp_enabled', 'Two-factor authentication enabled');
    return { recoveryCodes };
  }

  /** Turn two-factor off: needs the CURRENT password and a valid code (or recovery code). */
  async disable(userId: string, input: { password: string; code?: string; recoveryCode?: string }, now = new Date()) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.role !== 'ADMIN') throw new ForbiddenException('Two-factor is for admin accounts');
    if (!user.totpEnabledAt) {
      throw new BadRequestException({ error: 'TOTP_NOT_ENABLED', message: 'Two-factor is not enabled.' });
    }
    if (!(await bcrypt.compare(input.password ?? '', user.password))) {
      throw new UnauthorizedException('Invalid credentials');
    }
    const ok = await this.verifySecondFactor(user, input);
    if (!ok) throw new UnauthorizedException({ error: 'TOTP_CODE_INVALID', message: 'The code is wrong or expired.' });

    await this.clear(userId, now);
    await this.audit(userId, userId, 'totp_disabled', 'Two-factor authentication disabled');
    return { enabled: false };
  }

  /** Superadmin reset of ANOTHER admin's two-factor (lost device). Audited. */
  async resetFor(targetId: string, actor: { id: string; email: string }) {
    const target = await this.prisma.user.findUnique({ where: { id: targetId } });
    if (!target || target.role !== 'ADMIN') throw new BadRequestException('Admin not found');
    if (target.id === actor.id) {
      throw new BadRequestException(
        'Use "disable" with your password and a code to turn off your own two-factor.',
      );
    }
    const had = !!target.totpEnabledAt || !!target.totpSecret;
    await this.clear(targetId, new Date());
    await this.audit(actor.id, targetId, 'totp_reset', `Two-factor authentication reset for ${target.email}`, {
      resetBy: actor.email,
      hadTotp: had,
    });
    return { reset: true, hadTotp: had };
  }

  private async clear(userId: string, _now: Date) {
    await this.prisma.$transaction([
      this.prisma.totpRecoveryCode.deleteMany({ where: { userId } }),
      this.prisma.user.update({
        where: { id: userId },
        // Ends every session: a reset after a suspected compromise must not
        // leave the old (second-factor-less) sessions alive.
        data: { totpSecret: null, totpEnabledAt: null, totpLastStep: null, tokenVersion: { increment: 1 } },
      }),
    ]);
  }

  // ── login second step ─────────────────────────────────────────────────────

  private challengeSecret(): string {
    const base = process.env.JWT_SECRET ?? '';
    // Derived, so a challenge can never verify as a session token (and vice versa).
    return createHmac('sha256', base).update('montra:admin-totp-challenge:v1').digest('hex');
  }

  issueChallenge(user: { id: string; email: string | null; tokenVersion: number }): TotpChallengeResult {
    const challengeToken = this.jwt.sign(
      { typ: CHALLENGE_TYPE, sub: user.id, email: user.email, tv: user.tokenVersion ?? 0, jti: randomUUID() },
      { secret: this.challengeSecret(), expiresIn: CHALLENGE_TTL_SECONDS },
    );
    return { requiresTotp: true, challengeToken, expiresInSeconds: CHALLENGE_TTL_SECONDS };
  }

  parseChallenge(token: string): ChallengeClaims & { tokenVersion: number } {
    let payload: any;
    try {
      payload = this.jwt.verify(token, { secret: this.challengeSecret() });
    } catch {
      throw new UnauthorizedException({ error: 'TOTP_CHALLENGE_EXPIRED', message: 'Sign in again.' });
    }
    if (payload?.typ !== CHALLENGE_TYPE || !payload.sub || !payload.jti) {
      throw new UnauthorizedException({ error: 'TOTP_CHALLENGE_EXPIRED', message: 'Sign in again.' });
    }
    return { userId: payload.sub, challengeId: payload.jti, email: payload.email ?? '', tokenVersion: payload.tv ?? 0 };
  }

  /**
   * Exchange a challenge + code (or recovery code) for the verified admin row.
   * The caller (AuthService) mints the session. Bad codes count against the
   * challenge (5, then it is dead), the per-account login lockout and — via the
   * controller's throttle — the client IP.
   */
  async completeLogin(
    input: { challengeToken: string; code?: string; recoveryCode?: string },
    clientIp?: string,
  ) {
    const claims = this.parseChallenge(input.challengeToken);
    const ttlMs = CHALLENGE_TTL_SECONDS * 1000;

    if ((await this.attempts.failures(claims.challengeId)) >= this.attempts.maxFailures) {
      throw new HttpException(
        { error: 'TOTP_CHALLENGE_LOCKED', message: 'Too many wrong codes. Sign in again.' },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    if (claims.email && (await this.lockout.isLocked(claims.email, clientIp))) {
      throw new HttpException('Too many failed login attempts. Please try again later.', HttpStatus.TOO_MANY_REQUESTS);
    }

    const user = await this.prisma.user.findUnique({ where: { id: claims.userId }, include: { traderProfile: true } });
    // Same answer for every way a challenge can have gone stale: password
    // changed / signed out elsewhere (tokenVersion), account disabled, 2FA reset.
    if (
      !user ||
      !user.isActive ||
      user.role !== 'ADMIN' ||
      !user.totpEnabledAt ||
      (user.tokenVersion ?? 0) !== claims.tokenVersion
    ) {
      throw new UnauthorizedException({ error: 'TOTP_CHALLENGE_EXPIRED', message: 'Sign in again.' });
    }

    const ok = await this.verifySecondFactor(user, input);
    if (!ok) {
      const n = await this.attempts.recordFailure(claims.challengeId, ttlMs);
      if (claims.email) await this.lockout.recordFailure(claims.email, clientIp);
      if (n >= this.attempts.maxFailures) {
        this.logger.warn(`[security-alert] admin 2FA challenge for ${user.id} locked after ${n} wrong codes`);
        throw new HttpException(
          { error: 'TOTP_CHALLENGE_LOCKED', message: 'Too many wrong codes. Sign in again.' },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
      throw new UnauthorizedException({ error: 'TOTP_CODE_INVALID', message: 'The code is wrong or expired.' });
    }

    // Single use: the challenge cannot be exchanged a second time.
    await this.attempts.burn(claims.challengeId, ttlMs);
    if (claims.email) await this.lockout.reset(claims.email, clientIp);
    return user;
  }

  // ── code verification ─────────────────────────────────────────────────────

  /**
   * True when `input` carries a valid TOTP code (accepted once per 30 s step —
   * a replay inside the same step fails) or an unused recovery code (spent
   * atomically). Never throws on a wrong code.
   */
  async verifySecondFactor(
    user: { id: string; totpSecret: string | null; totpLastStep: number | null },
    input: { code?: string; recoveryCode?: string },
    now = new Date(),
  ): Promise<boolean> {
    if (input.recoveryCode?.trim()) return this.consumeRecoveryCode(user.id, input.recoveryCode);
    if (!input.code?.trim() || !user.totpSecret) return false;

    const step = checkTotp(input.code, decryptTotpSecret(user.totpSecret), now.getTime());
    if (step === null) return false;
    // Conditional write = atomic replay guard: only the first request to claim
    // this step (or a later one) wins; a concurrent duplicate matches 0 rows.
    const claimed = await this.prisma.user.updateMany({
      where: {
        id: user.id,
        OR: [{ totpLastStep: null }, { totpLastStep: { lt: step } }],
      },
      data: { totpLastStep: step },
    });
    return claimed.count === 1;
  }

  private async consumeRecoveryCode(userId: string, code: string): Promise<boolean> {
    const result = await this.prisma.totpRecoveryCode.updateMany({
      where: { userId, codeHash: hashRecoveryCode(code), usedAt: null },
      data: { usedAt: new Date() },
    });
    if (result.count === 1) {
      this.logger.warn(`[security-alert] admin ${userId} signed in / acted with a two-factor RECOVERY code`);
      return true;
    }
    return false;
  }

  private async audit(actorId: string, entityId: string, action: string, description: string, metadata: object = {}) {
    try {
      await this.activityLogs.create({
        userId: actorId,
        type: 'USER_UPDATED',
        entityType: 'user',
        entityId,
        action,
        description,
        metadata,
      });
    } catch (error) {
      // Audit logging must never be the reason a security action fails.
      this.logger.error(`Failed to write two-factor audit entry (${action}): ${(error as Error).message}`);
    }
  }
}
