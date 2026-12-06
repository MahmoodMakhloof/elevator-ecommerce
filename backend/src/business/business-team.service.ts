import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { parsePhone } from '../common/phone/international-phone';
import { ASSIGNABLE_ROLES } from './business-permissions';
import { MEMBERSHIP_ORDER, activeDelegatedMemberships, type MemberBusiness } from './member-sessions';

/** A business is a small shop, not an enterprise: bound the team so an invite loop cannot grow forever. */
export const MAX_TEAM_SIZE = 10;

const MEMBER_SELECT = {
  id: true,
  businessId: true,
  userId: true,
  invitedPhone: true,
  role: true,
  status: true,
  invitedAt: true,
  joinedAt: true,
  removedAt: true,
  user: { select: { id: true, name: true, loginPhone: true } },
} as const;

/** What the portals / app / admin show for one member. Never exposes passwords or contact data beyond the phone. */
export function memberView(m: any) {
  return {
    id: m.id,
    role: m.role,
    status: m.status,
    name: m.user?.name ?? null,
    phone: m.user?.loginPhone ?? m.invitedPhone ?? null,
    invitedAt: m.invitedAt,
    joinedAt: m.joinedAt,
    removedAt: m.removedAt,
  };
}

@Injectable()
export class BusinessTeamService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * The account user is the OWNER of the business. Idempotent; used by the team
   * list so that businesses created after the migration backfill get their row.
   */
  async ensureOwner(businessId: string) {
    const biz = await this.prisma.traderProfile.findUnique({ where: { id: businessId }, select: { id: true, userId: true } });
    if (!biz) throw new NotFoundException('Business not found');
    const existing = await this.prisma.businessMember.findFirst({ where: { businessId, role: 'OWNER' }, select: { id: true } });
    if (existing) return;
    try {
      await this.prisma.businessMember.create({
        data: { businessId, userId: biz.userId, role: 'OWNER', status: 'ACTIVE', joinedAt: new Date() },
      });
    } catch (err: any) {
      // Created concurrently (unique business+user): fine.
      if (err?.code !== 'P2002') throw err;
    }
  }

  async list(businessId: string, opts: { includeRemoved?: boolean } = {}) {
    await this.ensureOwner(businessId);
    const rows = await this.prisma.businessMember.findMany({
      where: { businessId, ...(opts.includeRemoved ? {} : { status: { not: 'REMOVED' } }) },
      select: MEMBER_SELECT,
      orderBy: [{ role: 'asc' }, { createdAt: 'asc' }],
    });
    // OWNER first, then by creation: `role asc` follows enum order (OWNER, SALES, ACCOUNTS).
    return rows.map(memberView);
  }

  /** Invite by mobile number. Existing account: linked now, ACTIVE once they confirm. No account: binds on first login. */
  async invite(businessId: string, actorUserId: string, rawPhone: string, role: string) {
    if (!(ASSIGNABLE_ROLES as readonly string[]).includes(role)) {
      throw new BadRequestException('Role must be SALES or ACCOUNTS');
    }
    const parsed = parsePhone(rawPhone);
    if (!parsed) throw new BadRequestException('Invalid mobile number');
    const phone = parsed.e164;

    await this.ensureOwner(businessId);
    const live = await this.prisma.businessMember.count({ where: { businessId, status: { not: 'REMOVED' } } });
    if (live >= MAX_TEAM_SIZE) throw new BadRequestException(`A team can have at most ${MAX_TEAM_SIZE} members`);

    const invitee = await this.prisma.user.findUnique({
      where: { loginPhone: phone },
      select: { id: true, role: true, isActive: true, anonymizedAt: true, traderProfile: { select: { id: true } } },
    });
    if (invitee) {
      if (!invitee.isActive || invitee.anonymizedAt) throw new BadRequestException('This account is disabled');
      if (invitee.role === 'ADMIN') throw new BadRequestException('This number cannot join a business team');
      if (invitee.traderProfile?.id === businessId) throw new ConflictException('This number is the account owner');
    }

    const existing = await this.prisma.businessMember.findFirst({
      where: { businessId, OR: [{ invitedPhone: phone }, ...(invitee ? [{ userId: invitee.id }] : [])] },
      select: { id: true, status: true },
    });
    if (existing && existing.status !== 'REMOVED') throw new ConflictException('This number is already on the team');

    const data = {
      userId: invitee?.id ?? null,
      invitedPhone: phone,
      role: role as any,
      status: 'INVITED' as const,
      invitedById: actorUserId,
      invitedAt: new Date(),
      joinedAt: null,
      removedAt: null,
    };
    try {
      const row = existing
        ? await this.prisma.businessMember.update({ where: { id: existing.id }, data, select: MEMBER_SELECT })
        : await this.prisma.businessMember.create({ data: { businessId, ...data }, select: MEMBER_SELECT });
      return memberView(row);
    } catch (err: any) {
      if (err?.code === 'P2002') throw new ConflictException('This number is already on the team');
      throw err;
    }
  }

  private async loadTarget(businessId: string, memberId: string) {
    const m = await this.prisma.businessMember.findFirst({ where: { id: memberId, businessId }, select: MEMBER_SELECT });
    if (!m || m.status === 'REMOVED') throw new NotFoundException('Member not found');
    if (m.role === 'OWNER') throw new BadRequestException('The owner cannot be changed or removed');
    return m;
  }

  async changeRole(businessId: string, memberId: string, role: string) {
    if (!(ASSIGNABLE_ROLES as readonly string[]).includes(role)) throw new BadRequestException('Role must be SALES or ACCOUNTS');
    await this.loadTarget(businessId, memberId);
    const row = await this.prisma.businessMember.update({ where: { id: memberId }, data: { role: role as any }, select: MEMBER_SELECT });
    return memberView(row);
  }

  /** Soft removal (the row stays for the audit trail); access ends on the next request. */
  async remove(businessId: string, memberId: string) {
    await this.loadTarget(businessId, memberId);
    const row = await this.prisma.businessMember.update({
      where: { id: memberId },
      data: { status: 'REMOVED', removedAt: new Date() },
      select: MEMBER_SELECT,
    });
    return memberView(row);
  }

  /**
   * Binds invites addressed to `phone` to `userId` and activates them. Called
   * right after a successful OTP sign-in: the code proved the user owns the number.
   * Returns how many invites were bound.
   */
  async bindInvites(userId: string, phone: string): Promise<number> {
    const pending = await this.prisma.businessMember.findMany({
      where: { status: 'INVITED', OR: [{ invitedPhone: phone }, { userId }] },
      select: { id: true, userId: true },
    });
    let bound = 0;
    for (const p of pending) {
      if (p.userId && p.userId !== userId) continue;
      try {
        const r = await this.prisma.businessMember.updateMany({
          where: { id: p.id, status: 'INVITED' },
          data: { userId, status: 'ACTIVE', joinedAt: new Date() },
        });
        bound += r.count;
      } catch (err: any) {
        // (business, user) already has a row: leave this invite pending.
        if (err?.code !== 'P2002') throw err;
      }
    }
    return bound;
  }

  /** Pending invites for the signed-in user (matched by their verified login phone). */
  async myInvitations(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { loginPhone: true } });
    const rows = await this.prisma.businessMember.findMany({
      where: { status: 'INVITED', OR: [{ userId }, ...(user?.loginPhone ? [{ invitedPhone: user.loginPhone }] : [])] },
      select: { id: true, role: true, invitedAt: true, business: { select: { id: true, companyName: true, logo: true } } },
      orderBy: { invitedAt: 'desc' },
    });
    return rows.map((r) => ({ id: r.id, role: r.role, invitedAt: r.invitedAt, business: r.business }));
  }

  /** Accept one invite addressed to this user (by phone). Only a verified login phone counts. */
  async acceptInvitation(userId: string, memberId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { loginPhone: true } });
    const m = await this.prisma.businessMember.findUnique({ where: { id: memberId }, select: { id: true, status: true, userId: true, invitedPhone: true } });
    const mine = !!m && ((m.userId && m.userId === userId) || (!m.userId && !!user?.loginPhone && m.invitedPhone === user.loginPhone));
    if (!m || m.status !== 'INVITED' || !mine) throw new NotFoundException('Invitation not found');
    try {
      await this.prisma.businessMember.update({ where: { id: m.id }, data: { userId, status: 'ACTIVE', joinedAt: new Date() } });
    } catch (err: any) {
      if (err?.code === 'P2002') throw new ConflictException('You are already on this team');
      throw err;
    }
    return { accepted: true };
  }

  /** Businesses a delegated member may act for (SALES/ACCOUNTS, active), most recent first. */
  myAccess(userId: string): Promise<MemberBusiness[]> {
    return activeDelegatedMemberships(this.prisma as any, userId);
  }

  /** The businesses this user belongs to as a member (not as owner): for the app's business switcher. */
  async myBusinesses(userId: string) {
    const rows = await this.prisma.businessMember.findMany({
      where: { userId, status: 'ACTIVE' },
      select: { role: true, business: { select: { id: true, companyName: true, logo: true, isSupplier: true, isCabinManufacturer: true, isActive: true } } },
      orderBy: MEMBERSHIP_ORDER,
    });
    return rows.filter((r) => r.business?.isActive !== false).map((r) => ({ role: r.role, business: r.business }));
  }
}
