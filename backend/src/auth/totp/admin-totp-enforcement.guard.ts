import { CanActivate, ExecutionContext, ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../../prisma/prisma.service';
import { readRegistryBoolean } from '../../settings/settings-reader';
import { ALLOW_TOTP_ENROLLMENT_KEY } from './allow-totp-enrollment.decorator';
import { readTotpKey } from './totp-crypto';

export const ADMIN_TOTP_REQUIRED_KEY = 'security.adminTotpRequired';
export const TOTP_ENROLLMENT_REQUIRED = 'TOTP_ENROLLMENT_REQUIRED';

/**
 * "Two-factor required" enforcement (security audit SEC-11), registered
 * globally AFTER the JWT guard so `request.user` is already the database row.
 *
 * With `security.adminTotpRequired` on, an ADMIN who has not finished
 * enrolling still gets a session — but a restricted one: every route except
 * those marked @AllowTotpEnrollment answers 403 TOTP_ENROLLMENT_REQUIRED. That
 * is the anti-lockout design: they can always reach the enrolment screen.
 *
 * Two more anti-lockout rules:
 *  - the setting is ignored while no usable TOTP_ENCRYPTION_KEY is configured
 *    (enrolment would be impossible, so enforcing would lock everybody out);
 *  - a failed settings read fails OPEN (readRegistryBoolean falls back to the
 *    default "off"), the same stance the other registry readers take.
 */
@Injectable()
export class AdminTotpEnforcementGuard implements CanActivate {
  private readonly logger = new Logger(AdminTotpEnforcementGuard.name);
  private warnedNoKey = false;

  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const user = request?.user;
    // Anonymous (public) routes and every non-admin role are out of scope.
    if (!user || user.role !== 'ADMIN') return true;
    // Already enrolled: the login second step already happened.
    if (user.totpEnabledAt) return true;

    const allowed = this.reflector.getAllAndOverride<boolean>(ALLOW_TOTP_ENROLLMENT_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (allowed) return true;

    const required = await readRegistryBoolean(this.prisma, ADMIN_TOTP_REQUIRED_KEY);
    if (!required) return true;

    if (!readTotpKey()) {
      if (!this.warnedNoKey) {
        this.warnedNoKey = true;
        this.logger.error(
          `[security-alert] ${ADMIN_TOTP_REQUIRED_KEY} is on but TOTP_ENCRYPTION_KEY is not configured: NOT enforcing (admins could not enrol).`,
        );
      }
      return true;
    }

    throw new ForbiddenException({
      statusCode: 403,
      error: TOTP_ENROLLMENT_REQUIRED,
      message: 'Two-factor authentication is required for admins. Set up your authenticator to continue.',
    });
  }
}
