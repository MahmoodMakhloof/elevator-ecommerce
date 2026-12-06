import { SetMetadata } from '@nestjs/common';
import { BusinessGuard, type BusinessContext } from './business.guard';
import { can, type BusinessAction } from './business-permissions';

export const MEMBER_ACTION_KEY = 'memberAction';

/**
 * Opens a TRADER / CABIN_MANUFACTURER endpoint to an ACTIVE delegated team
 * member (SALES / ACCOUNTS) whose role may perform `action`
 * (business-permissions.ts). RolesGuard does the work: the member names the
 * business with X-Business-Id (default: most recent membership), the role is
 * re-read from the database on every request, and the handler then runs
 * exactly as it would for the business's own account (`req.user` becomes the
 * business owner, with `actingMember` recording who really acted).
 *
 * No decorator = no member access: owner-only endpoints (profile, team, pay
 * dues, payout settings…) stay owner-only. Owners are unaffected.
 */
export const MemberAccess = (action: BusinessAction) => SetMetadata(MEMBER_ACTION_KEY, action);

/** Who really acted when a member used an owner endpoint (audit). */
export interface ActingMember {
  userId: string;
  role: BusinessContext['role'];
  memberId: string | null;
}

interface PrismaLike {
  businessMember: { findFirst: (args: any) => Promise<any> };
  traderProfile: { findUnique: (args: any) => Promise<any> };
}

/**
 * The request user to run a member-access handler as, or null when the
 * member may not: no ACTIVE delegated membership (removed, invited, none),
 * a role the matrix refuses for `action`, a deactivated business or owner, or
 * a business whose account role the endpoint does not serve.
 */
export async function resolveActingMember(
  prisma: PrismaLike,
  user: { id: string; role?: string; traderProfile?: unknown; isActive?: boolean },
  requestedBusinessId: string | undefined,
  action: string,
  allowedAccountRoles: readonly string[],
): Promise<{ user: Record<string, unknown>; business: BusinessContext } | null> {
  if (!user || user.isActive === false || user.traderProfile) return null;
  if (user.role === 'ADMIN' || user.role === 'FINANCE') return null;
  // resolve() reads no metadata: the reflector is not needed here.
  const ctx = await new BusinessGuard(null as any, prisma as any).resolve(user, requestedBusinessId);
  if (!ctx || ctx.via !== 'MEMBER' || !can(ctx.role, action)) return null;
  const profile = await prisma.traderProfile.findUnique({
    where: { id: ctx.businessId },
    include: { user: { select: { id: true, email: true, role: true, isActive: true } } },
  });
  const owner = profile?.user;
  if (!profile || profile.isActive === false || !owner || owner.isActive === false) return null;
  if (!allowedAccountRoles.includes(owner.role)) return null;
  const { user: _owner, ...traderProfile } = profile;
  const actingMember: ActingMember = { userId: user.id, role: ctx.role, memberId: ctx.memberId };
  return {
    user: {
      id: owner.id,
      email: owner.email,
      role: owner.role,
      isActive: true,
      isSuperAdmin: false,
      traderProfile,
      actingMember,
    },
    business: ctx,
  };
}

/**
 * The user who really performed a request, for "who changed it" fields
 * (status history, price history, delivery confirmation): the acting team
 * member when there is one, else the signed-in user. Ownership fields (which
 * business, whose listing) keep using the owner (`req.user.id`).
 */
export function actorIdOf(user: { id?: string; actingMember?: { userId?: string } | null } | null | undefined): string | undefined {
  return user?.actingMember?.userId || user?.id;
}
