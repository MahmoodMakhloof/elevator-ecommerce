import { GeoPoint, distanceKm } from './distance';

/** The two reads this needs (PrismaService or a test double). */
export interface RegionDistanceDb {
  region: {
    // `any` args so PrismaService's generic findMany is assignable.
    findMany(args: any): Promise<Array<{ id: string; latitude: number | null; longitude: number | null }>>;
  };
}

/**
 * Distance (whole km, null when unknown) from one origin region to each target,
 * keyed by the caller's ids. One query for all the coordinates.
 *
 *   regionDistances(prisma, request.regionId, [[offer.traderId, trader.regionId], ...])
 */
export async function regionDistances<K>(
  db: RegionDistanceDb,
  originRegionId: string | null | undefined,
  targets: Array<[K, string | null | undefined]>,
): Promise<Map<K, number | null>> {
  const out = new Map<K, number | null>();
  for (const [k] of targets) out.set(k, null);
  if (!originRegionId || !targets.some(([, r]) => !!r)) return out;
  const ids = [...new Set([originRegionId, ...targets.map(([, r]) => r).filter((r): r is string => !!r)])];
  const rows = await db.region.findMany({ where: { id: { in: ids } }, select: { id: true, latitude: true, longitude: true } });
  const points = new Map<string, GeoPoint>(rows.map((r) => [r.id, r]));
  const origin = points.get(originRegionId);
  for (const [k, r] of targets) out.set(k, r ? distanceKm(origin, points.get(r)) : null);
  return out;
}
