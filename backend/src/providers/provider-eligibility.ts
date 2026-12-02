/**
 * Who counts as a service provider. Shared with other modules (tenders reads
 * `isVerifiedCompanyProvider`): keep these names and signatures stable.
 *
 * A provider is a User whose pro verification was approved by an admin
 * (proType + proVerifiedAt) and who created a ServiceProviderProfile. A
 * revoked verification (proVerifiedAt back to null) takes the profile out of
 * the directory and out of matching at once, without touching the row.
 */

type ProType = 'TECHNICIAN' | 'COMPANY';

/**
 * The minimum Prisma surface used here: PrismaService or a transaction client
 * (typed loosely on purpose so both fit without casts at the call site).
 */
export interface EligibilityPrisma {
  user: { findUnique(args: any): PromiseLike<any> };
}

export interface ProviderEligibility {
  /** Approved technician or company (may create a profile). */
  verifiedPro: boolean;
  proType: ProType | null;
  /** Has a profile. */
  providerId: string | null;
  /** Profile hidden by moderation. */
  hidden: boolean;
}

export async function providerEligibility(prisma: EligibilityPrisma, userId: string): Promise<ProviderEligibility> {
  const u: {
    isActive: boolean;
    proType: ProType | null;
    proVerifiedAt: Date | null;
    serviceProviderProfile: { id: string; hiddenAt: Date | null } | null;
  } | null = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      isActive: true,
      proType: true,
      proVerifiedAt: true,
      serviceProviderProfile: { select: { id: true, hiddenAt: true } },
    },
  });
  const verifiedPro = !!u && u.isActive && !!u.proType && !!u.proVerifiedAt;
  return {
    verifiedPro,
    proType: u?.proType ?? null,
    providerId: u?.serviceProviderProfile?.id ?? null,
    hidden: !!u?.serviceProviderProfile?.hiddenAt,
  };
}

/**
 * Tenders: only verified companies may join and bid. True when the user is an
 * active, admin-verified COMPANY with a ServiceProviderProfile that moderation
 * has not hidden.
 */
export async function isVerifiedCompanyProvider(prisma: EligibilityPrisma, userId: string): Promise<boolean> {
  const e = await providerEligibility(prisma, userId);
  return e.verifiedPro && e.proType === 'COMPANY' && !!e.providerId && !e.hidden;
}

/** Same for any verified provider (technician or company). */
export async function isVerifiedProvider(prisma: EligibilityPrisma, userId: string): Promise<boolean> {
  const e = await providerEligibility(prisma, userId);
  return e.verifiedPro && !!e.providerId && !e.hidden;
}
