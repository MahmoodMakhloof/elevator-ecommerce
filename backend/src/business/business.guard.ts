import { CanActivate, ExecutionContext, ForbiddenException, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../prisma/prisma.service';
import { BusinessAction, BusinessRole, can } from './business-permissions';
import { MEMBERSHIP_ORDER } from './member-sessions';

export const BUSINESS_ACTION_KEY = 'businessAction';

/** Declares the action a handler performs on behalf of a business. Required: no decorator = denied. */
export const BusinessActionRequired = (action: BusinessAction) => SetMetadata(BUSINESS_ACTION_KEY, action);

/** What the guard attaches to `request.business`. */
export interface BusinessContext {
  businessId: string;
  role: BusinessRole;
  /** OWNER row id when known; the account user is the owner even before the row exists. */
  memberId: string | null;
  via: 'OWNER' | 'MEMBER';
  isSupplier: boolean;
  isCabinManufacturer: boolean;
}

/**
 * Resolves who is acting for which business, then checks the matrix.
 *
 *  - The account user (User.traderProfile) is the OWNER of that business. This
 *    holds with or without a business_members row, so existing single-user
 *    traders work untouched.
 *  - Anyone else acts through an ACTIVE membership, naming the business with
 *    `X-Business-Id` (defaults to the most recently joined active membership,
 *    the same one a business sign-in returns as `business`).
 *  - Role is read from the database on every request, never from the token:
 *    removing a member locks them out at once.
 *  - DEFAULT-DENY: missing action metadata, unknown action, unknown role,
 *    deactivated business or user all end in 403.
 */
@Injectable()
export class BusinessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const action = this.reflector.getAllAndOverride<string>(BUSINESS_ACTION_KEY, [context.getHandler(), context.getClass()]);
    const req = context.switchToHttp().getRequest();
    const user = req.user;
    if (!action || !user || user.isActive === false) throw new ForbiddenException('Forbidden resource');

    // RolesGuard already let a team member in through @MemberAccess and swapped
    // req.user to the business owner. Re-resolving here would see the owner's
    // traderProfile and answer OWNER (escalation): keep the member context it
    // resolved and check this action against the member's own role.
    if (user.actingMember) {
      const held: BusinessContext | undefined = req.business;
      const own = user.traderProfile?.id;
      if (!held || held.via !== 'MEMBER' || !own || held.businessId !== own || !can(held.role, action)) {
        throw new ForbiddenException('Forbidden resource');
      }
      return true;
    }

    const ctx = await this.resolve(user, headerValue(req.headers?.['x-business-id']));
    if (!ctx || !can(ctx.role, action)) throw new ForbiddenException('Forbidden resource');
    req.business = ctx;
    return true;
  }

  async resolve(user: { id: string; role?: string; traderProfile?: any }, requestedBusinessId?: string): Promise<BusinessContext | null> {
    const own = user.traderProfile;
    const wantsOther = !!requestedBusinessId && (!own || requestedBusinessId !== own.id);

    if (own && !wantsOther) {
      if (own.isActive === false) return null;
      const ownerRow = await this.prisma.businessMember.findFirst({
        where: { businessId: own.id, userId: user.id, role: 'OWNER', status: 'ACTIVE' },
        select: { id: true },
      });
      return {
        businessId: own.id,
        role: 'OWNER',
        memberId: ownerRow?.id ?? null,
        via: 'OWNER',
        isSupplier: own.isSupplier === true,
        isCabinManufacturer: own.isCabinManufacturer === true,
      };
    }

    // Admins act through their own app, never as a business member.
    if (user.role === 'ADMIN') return null;

    const member = await this.prisma.businessMember.findFirst({
      where: {
        userId: user.id,
        status: 'ACTIVE',
        // OWNER rows belong to the owner path above; a non-owner naming another
        // business can only ever act through a delegated role.
        role: { in: ['SALES', 'ACCOUNTS'] },
        // Filtered before ordering: a deactivated business must never shadow
        // the member's next active one (default business = most recent ACTIVE).
        business: { isActive: true },
        ...(requestedBusinessId ? { businessId: requestedBusinessId } : {}),
      },
      orderBy: MEMBERSHIP_ORDER,
      include: { business: { select: { id: true, isActive: true, isSupplier: true, isCabinManufacturer: true } } },
    });
    if (!member || !member.business || member.business.isActive === false) return null;
    return {
      businessId: member.businessId,
      role: member.role as BusinessRole,
      memberId: member.id,
      via: 'MEMBER',
      isSupplier: member.business.isSupplier === true,
      isCabinManufacturer: member.business.isCabinManufacturer === true,
    };
  }
}

function headerValue(v: unknown): string | undefined {
  const s = Array.isArray(v) ? v[0] : v;
  return typeof s === 'string' && s.trim() ? s.trim() : undefined;
}
