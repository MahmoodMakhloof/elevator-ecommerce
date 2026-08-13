import { Prisma } from '@prisma/client';

/**
 * A cabin factory reaches the storefront only when a customer could actually
 * get a quote from it. Without the pricing check, a factory appears on
 * /design-cabin and fails at quote time with "has not configured cabin pricing
 * yet"; without the verified check, admin has no publish step.
 */
export interface ManufacturerVisibilityState {
  isActive: boolean;
  isVerified: boolean;
  hasActivePricing: boolean;
}

export const PUBLIC_MANUFACTURER_WHERE: Prisma.TraderProfileWhereInput = {
  isCabinManufacturer: true,
  isActive: true,
  isVerified: true,
  cabinPricingProfile: { is: { isActive: true } },
};

export function visibilityBlockers(state: ManufacturerVisibilityState): string[] {
  const blockers: string[] = [];
  if (!state.isActive) blockers.push('deactivated');
  if (!state.isVerified) blockers.push('not verified');
  if (!state.hasActivePricing) blockers.push('no active pricing profile');
  return blockers;
}

export function isPubliclyVisible(state: ManufacturerVisibilityState): boolean {
  return visibilityBlockers(state).length === 0;
}
