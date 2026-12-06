import { capabilitiesOf, type BusinessCapabilities, type BusinessRole } from './business-permissions';

/** Roles a non-owner can hold; OWNER always acts through the account's own TraderProfile. */
export const DELEGATED_ROLES = ['SALES', 'ACCOUNTS'] as const;

/** A business a delegated member may act for (what a business sign-in returns). */
export interface MemberBusiness {
  id: string;
  companyName: string;
  logo: string | null;
  role: BusinessRole;
  via: 'OWNER' | 'MEMBER';
  capabilities: BusinessCapabilities;
}

/** Same ordering as BusinessGuard's default: the most recently joined first. */
export const MEMBERSHIP_ORDER = [{ joinedAt: 'desc' as const }, { createdAt: 'desc' as const }];

interface MembershipReader {
  businessMember: {
    findMany: (args: any) => Promise<
      Array<{
        role: string;
        business: {
          id: string;
          companyName: string;
          logo: string | null;
          isActive: boolean | null;
          isSupplier: boolean | null;
          isCabinManufacturer: boolean | null;
        } | null;
      }>
    >;
  };
}

/**
 * ACTIVE delegated memberships (SALES / ACCOUNTS) of a user in active
 * businesses, most recent first. INVITED and REMOVED rows never count, and
 * an OWNER row is never returned here: owner-only powers come only from
 * owning the business itself.
 */
export async function activeDelegatedMemberships(prisma: MembershipReader, userId: string): Promise<MemberBusiness[]> {
  const rows = await prisma.businessMember.findMany({
    where: { userId, status: 'ACTIVE', role: { in: [...DELEGATED_ROLES] }, business: { isActive: true } },
    orderBy: MEMBERSHIP_ORDER,
    select: {
      role: true,
      business: { select: { id: true, companyName: true, logo: true, isActive: true, isSupplier: true, isCabinManufacturer: true } },
    },
  });
  return rows
    .filter((r) => !!r.business && r.business.isActive !== false && (DELEGATED_ROLES as readonly string[]).includes(r.role))
    .map((r) => ({
      id: r.business!.id,
      companyName: r.business!.companyName,
      logo: r.business!.logo ?? null,
      role: r.role as BusinessRole,
      via: 'MEMBER' as const,
      capabilities: capabilitiesOf(r.business!),
    }));
}

/** The owner's own business in the same shape (business sign-in of an account that owns one). */
export function ownedBusiness(profile: {
  id: string;
  companyName?: string | null;
  logo?: string | null;
  isSupplier?: boolean | null;
  isCabinManufacturer?: boolean | null;
}): MemberBusiness {
  return {
    id: profile.id,
    companyName: profile.companyName ?? '',
    logo: profile.logo ?? null,
    role: 'OWNER',
    via: 'OWNER',
    capabilities: capabilitiesOf(profile),
  };
}
