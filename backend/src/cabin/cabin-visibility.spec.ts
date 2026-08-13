import {
  PUBLIC_MANUFACTURER_WHERE,
  isPubliclyVisible,
  visibilityBlockers,
} from './cabin-visibility';

describe('cabin visibility', () => {
  const visible = { isActive: true, isVerified: true, hasActivePricing: true };

  it('lists a factory only when active, verified and priced', () => {
    expect(isPubliclyVisible(visible)).toBe(true);
    expect(visibilityBlockers(visible)).toEqual([]);
  });

  it('names every failing condition', () => {
    expect(visibilityBlockers({ ...visible, isActive: false })).toEqual(['deactivated']);
    expect(visibilityBlockers({ ...visible, isVerified: false })).toEqual(['not verified']);
    expect(visibilityBlockers({ ...visible, hasActivePricing: false })).toEqual([
      'no active pricing profile',
    ]);
    expect(
      visibilityBlockers({ isActive: false, isVerified: false, hasActivePricing: false }),
    ).toEqual(['deactivated', 'not verified', 'no active pricing profile']);
  });

  it('exposes a prisma filter matching the same rule', () => {
    expect(PUBLIC_MANUFACTURER_WHERE).toEqual({
      isCabinManufacturer: true,
      isActive: true,
      isVerified: true,
      cabinPricingProfile: { is: { isActive: true } },
    });
  });
});
