/**
 * Parse an optional numeric query param into an integer clamped to
 * [min, max]. Missing, empty or non-numeric input falls back to `fallback`
 * — a raw `parseInt` would hand NaN or 1e9 straight to Prisma's `take`.
 */
export function clampQueryInt(
  raw: string | undefined,
  fallback: number,
  min: number,
  max: number,
): number {
  const n = raw === undefined || raw === '' ? NaN : parseInt(raw, 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(Math.max(n, min), max);
}
