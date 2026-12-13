import { BCRYPT_COST } from '../common/auth/password-policy';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { UserRole } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ActivityLogsService } from '../activity-logs/activity-logs.service';
import { CreateAdminDto } from './dto/admin-account.dto';

/** The columns an admin row exposes. Never widen this to include `password`. */
const ADMIN_FIELDS = {
  id: true,
  name: true,
  email: true,
  phone: true,
  role: true,
  isActive: true,
  isSuperAdmin: true,
  // Two-factor state for the Admins screen (never the secret itself).
  totpEnabledAt: true,
  createdAt: true,
  updatedAt: true,
} as const;

export interface ActingSuperAdmin {
  id: string;
  email: string;
}

/**
 * Creating and disabling admins. Reachable only through SuperAdminGuard: an
 * ordinary admin minting another admin is privilege escalation, and the
 * corresponding path through PATCH /users/:id is closed off in UsersService.
 *
 * Deleting an admin outright is deliberately not here — admins are referenced
 * by activity logs and purge audits, so erasing one is a purge, and purges have
 * their own preview/confirm/archive ritual in PurgeService.
 */
@Injectable()
export class AdminAccountsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activityLogs: ActivityLogsService,
  ) {}

  list() {
    return this.prisma.user.findMany({
      where: { role: UserRole.ADMIN },
      select: ADMIN_FIELDS,
      orderBy: { createdAt: 'asc' },
    });
  }

  async create(dto: CreateAdminDto, actor: ActingSuperAdmin) {
    const email = dto.email.trim().toLowerCase();

    // Emails are unique across all users, not just admins, so a collision with
    // a customer has to surface as a 409 rather than a unique-index 500.
    const taken = await this.prisma.user.findUnique({ where: { email } });
    if (taken) {
      throw new ConflictException('A user with this email already exists');
    }

    const admin = await this.prisma.user.create({
      data: {
        email,
        name: dto.name,
        phone: dto.phone,
        password: await bcrypt.hash(dto.password, BCRYPT_COST),
        role: UserRole.ADMIN,
        // Created by a superadmin, who vouches for the address.
        emailVerifiedAt: new Date(),
        isActive: true,
        // Stated rather than left to the schema default, so that reading this
        // file answers "can the API mint a superadmin?" without a detour.
        isSuperAdmin: false,
      },
      select: ADMIN_FIELDS,
    });

    await this.log(() =>
      this.activityLogs.logUserCreated(admin.id, actor.id, admin.name, {
        role: UserRole.ADMIN,
        createdBy: actor.email,
      }),
    );

    return admin;
  }

  async setActive(id: string, isActive: boolean, actor: ActingSuperAdmin) {
    const target = await this.prisma.user.findUnique({ where: { id } });
    if (!target || target.role !== UserRole.ADMIN) {
      throw new NotFoundException('Admin not found');
    }

    if (!isActive) {
      if (target.id === actor.id) {
        throw new BadRequestException('You cannot deactivate your own account');
      }
      // Deactivating another superadmin is allowed — that is the break-glass
      // path for a compromised account — but the platform must never be left
      // without one, since the flag can only be restored from a shell.
      if (target.isSuperAdmin) {
        const activeSuperAdmins = await this.prisma.user.count({
          where: { role: UserRole.ADMIN, isSuperAdmin: true, isActive: true },
        });
        if (activeSuperAdmins <= 1) {
          throw new BadRequestException(
            'This is the last active superadmin. Deactivating it would leave nobody able to manage the platform.',
          );
        }
      }
    }

    const updated = await this.prisma.user.update({
      where: { id },
      data: {
        isActive,
        // JwtStrategy already rejects an inactive user on every request, so the
        // lockout is immediate either way. The bump is what stops a token
        // issued *before* the deactivation from working again once the account
        // is restored.
        tokenVersion: { increment: 1 },
      },
      select: ADMIN_FIELDS,
    });

    await this.log(() =>
      this.activityLogs.logUserStatusChanged(
        target.id,
        actor.id,
        target.name,
        target.isActive,
        isActive,
        { changedBy: actor.email },
      ),
    );

    return updated;
  }

  /** Audit logging must never be the reason an admin action fails. */
  private async log(write: () => Promise<unknown>): Promise<void> {
    try {
      await write();
    } catch (error) {
      console.error('Failed to log admin-account activity:', error);
    }
  }
}
