/**
 * Straight-line distance between two geo Regions (their centre points,
 * Region.latitude/longitude, docs/GEOGRAPHY.md). Used for the «3 كم» labels
 * on offer lists and nearby jobs (docs/API_V2.md). Pure, no Prisma.
 *
 * It is a region-centre estimate, not a street distance: two parties in the
 * same region are 0 km apart. Unknown coordinates on either side → null, so
 * the UI simply leaves the label out.
 */

export interface GeoPoint {
  latitude: number | null | undefined;
  longitude: number | null | undefined;
}

const EARTH_RADIUS_KM = 6371.0088;

function valid(p: GeoPoint | null | undefined): p is { latitude: number; longitude: number } {
  if (!p) return false;
  const { latitude: lat, longitude: lng } = p;
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180
  );
}

/** Great-circle (haversine) distance in km, unrounded; null when a point is unknown. */
export function haversineKm(a: GeoPoint | null | undefined, b: GeoPoint | null | undefined): number | null {
  if (!valid(a) || !valid(b)) return null;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.latitude - a.latitude);
  const dLng = rad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Whole kilometres (Math.round), null when unknown. */
export function distanceKm(a: GeoPoint | null | undefined, b: GeoPoint | null | undefined): number | null {
  const d = haversineKm(a, b);
  return d === null ? null : Math.round(d);
}

/**
 * Distance from one origin region to many target regions, by region id.
 * `points` maps region id → coordinates (missing id = unknown).
 */
export function distancesFrom(
  originRegionId: string | null | undefined,
  targetRegionIds: Array<string | null | undefined>,
  points: Map<string, GeoPoint>,
): Array<number | null> {
  const origin = originRegionId ? points.get(originRegionId) : undefined;
  return targetRegionIds.map((id) => (id ? distanceKm(origin, points.get(id)) : null));
}
