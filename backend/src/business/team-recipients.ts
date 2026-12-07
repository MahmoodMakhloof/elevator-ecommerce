/**
 * Active delegated team members (business_members, ACTIVE, user bound) of
 * businesses, by role: who a business notice fans out to besides the owner
 * (notice-audience.ts decides the roles). Never throws: a failed read means
 * owner only.
 */
export interface TeamReader {
  businessMember: { findMany: (args: any) => Promise<Array<{ businessId: string; userId: string | null; role: string }>> };
}

export async function teamMemberUserIds(
  prisma: TeamReader,
  businessIds: string[],
  roles: readonly string[],
): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  const ids = [...new Set(businessIds.filter(Boolean))];
  const wanted = roles.filter((r) => r === 'SALES' || r === 'ACCOUNTS');
  if (!ids.length || !wanted.length) return out;
  try {
    const rows = await prisma.businessMember.findMany({
      where: { businessId: { in: ids }, status: 'ACTIVE', role: { in: wanted }, userId: { not: null } },
      select: { businessId: true, userId: true, role: true },
    });
    for (const r of rows) {
      if (!r.userId) continue;
      out.set(r.businessId, [...new Set([...(out.get(r.businessId) ?? []), r.userId])]);
    }
  } catch {
    // owner only
  }
  return out;
}
