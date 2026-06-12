/**
 * Degressive (marginal) commission bands.
 *
 * Replaces the old flat `rate + fixed EGP cap` scheme for spare-part pricing:
 * each band's rate applies only to the slice of the supplier price that falls
 * inside that band (like income-tax brackets), so commission keeps growing
 * with order value while the *effective* rate decreases — large tickets never
 * hit an absurd flat cap (1000 EGP on a 500k order = 0.2%) nor an off-putting
 * flat percentage (5% on 300k = 15k EGP).
 *
 * Stored in SystemSetting key `commission_bands` as a JSON array ordered by
 * `upTo` ascending, with the last band's `upTo = null` (infinity):
 *   [{ "upTo": 25000, "rate": 0.05 }, { "upTo": 100000, "rate": 0.03 }, { "upTo": null, "rate": 0.015 }]
 */

export interface CommissionBand {
  /** Upper bound of the band in EGP (exclusive start = previous band's upTo). null = no upper bound (last band). */
  upTo: number | null;
  /** Fraction in [0, 1], e.g. 0.05 = 5% */
  rate: number;
}

export const COMMISSION_BANDS_KEY = "commission_bands";

export const DEFAULT_COMMISSION_BANDS: CommissionBand[] = [
  { upTo: 25000, rate: 0.05 },
  { upTo: 100000, rate: 0.03 },
  { upTo: null, rate: 0.015 },
];

/**
 * Marginal calculation: each band taxes only its own slice.
 * calculateBandedCommission(300000, DEFAULT) =
 *   25000×5% + 75000×3% + 200000×1.5% = 1250 + 2250 + 3000 = 6500
 */
export function calculateBandedCommission(
  supplierPrice: number,
  bands: CommissionBand[]
): number {
  if (!Number.isFinite(supplierPrice) || supplierPrice <= 0) return 0;

  let commission = 0;
  let previousUpTo = 0;

  for (const band of bands) {
    const bandCeiling = band.upTo ?? Infinity;
    const sliceStart = previousUpTo;
    const sliceEnd = Math.min(supplierPrice, bandCeiling);

    if (sliceEnd > sliceStart) {
      commission += (sliceEnd - sliceStart) * band.rate;
    }

    if (supplierPrice <= bandCeiling) break;
    previousUpTo = bandCeiling;
  }

  return commission;
}

/**
 * Validate a bands array. Returns an error message (English, surfaced to admin UI)
 * or null when valid.
 */
export function validateCommissionBands(bands: unknown): string | null {
  if (!Array.isArray(bands) || bands.length === 0) {
    return "Commission bands must be a non-empty array";
  }

  let previousUpTo = 0;
  for (let i = 0; i < bands.length; i++) {
    const band = bands[i] as CommissionBand;
    const isLast = i === bands.length - 1;

    if (typeof band !== "object" || band === null) {
      return `Band #${i + 1} must be an object with upTo and rate`;
    }

    if (typeof band.rate !== "number" || !Number.isFinite(band.rate) || band.rate < 0 || band.rate > 1) {
      return `Band #${i + 1}: rate must be a number between 0 and 1 (fraction, e.g. 0.05 = 5%)`;
    }

    if (isLast) {
      if (band.upTo !== null) {
        return "The last band must have upTo = null (no upper bound)";
      }
    } else {
      if (typeof band.upTo !== "number" || !Number.isFinite(band.upTo) || band.upTo <= 0) {
        return `Band #${i + 1}: upTo must be a positive number (EGP)`;
      }
      if (band.upTo <= previousUpTo) {
        return `Band #${i + 1}: upTo (${band.upTo}) must be greater than the previous band's upTo (${previousUpTo})`;
      }
      previousUpTo = band.upTo;
    }
  }

  return null;
}

/**
 * Parse the raw SystemSetting value. Returns null when the value is missing
 * or invalid (caller falls back to legacy rate+cap behavior).
 */
export function parseCommissionBands(raw: string | null | undefined): CommissionBand[] | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return validateCommissionBands(parsed) === null ? (parsed as CommissionBand[]) : null;
  } catch {
    return null;
  }
}

/**
 * Active bands for charging the supplier-side commission: the configured
 * SystemSetting row when valid, otherwise the recommended defaults.
 */
export async function getActiveCommissionBands(prisma: {
  systemSetting: { findUnique: (args: { where: { key: string } }) => Promise<{ value: string } | null> };
}): Promise<CommissionBand[]> {
  const row = await prisma.systemSetting.findUnique({ where: { key: COMMISSION_BANDS_KEY } });
  return parseCommissionBands(row?.value) ?? DEFAULT_COMMISSION_BANDS;
}
