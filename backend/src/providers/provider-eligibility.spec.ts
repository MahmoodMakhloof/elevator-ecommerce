import { isVerifiedCompanyProvider, isVerifiedProvider, providerEligibility } from './provider-eligibility';

/** Who may use the business app «خدمات» mode and bid on tenders (sign-in eligibility). */
type Row = {
  isActive: boolean;
  proType: 'TECHNICIAN' | 'COMPANY' | null;
  proVerifiedAt: Date | null;
  serviceProviderProfile: { id: string; hiddenAt: Date | null } | null;
};
const prismaWith = (row: Row | null) => ({ user: { findUnique: async () => row } });
const verified = new Date('2026-11-01T00:00:00Z');

describe('provider eligibility', () => {
  it('a verified company with a profile is a provider and may bid on tenders', async () => {
    const p = prismaWith({ isActive: true, proType: 'COMPANY', proVerifiedAt: verified, serviceProviderProfile: { id: 'sp1', hiddenAt: null } });
    expect(await providerEligibility(p, 'u1')).toEqual({ verifiedPro: true, proType: 'COMPANY', providerId: 'sp1', hidden: false });
    expect(await isVerifiedProvider(p, 'u1')).toBe(true);
    expect(await isVerifiedCompanyProvider(p, 'u1')).toBe(true);
  });

  it('a verified technician is a provider but never a tender bidder', async () => {
    const p = prismaWith({ isActive: true, proType: 'TECHNICIAN', proVerifiedAt: verified, serviceProviderProfile: { id: 'sp2', hiddenAt: null } });
    expect(await isVerifiedProvider(p, 'u2')).toBe(true);
    expect(await isVerifiedCompanyProvider(p, 'u2')).toBe(false);
  });

  it('a verified pro without a profile yet may sign in and create one, but is not listed', async () => {
    const p = prismaWith({ isActive: true, proType: 'COMPANY', proVerifiedAt: verified, serviceProviderProfile: null });
    const e = await providerEligibility(p, 'u3');
    expect(e.verifiedPro).toBe(true);
    expect(e.providerId).toBeNull();
    expect(await isVerifiedProvider(p, 'u3')).toBe(false);
    expect(await isVerifiedCompanyProvider(p, 'u3')).toBe(false);
  });

  it('a revoked verification, an inactive account or a hidden profile is out', async () => {
    const revoked = prismaWith({ isActive: true, proType: 'COMPANY', proVerifiedAt: null, serviceProviderProfile: { id: 'sp4', hiddenAt: null } });
    expect((await providerEligibility(revoked, 'u4')).verifiedPro).toBe(false);
    expect(await isVerifiedCompanyProvider(revoked, 'u4')).toBe(false);
    const inactive = prismaWith({ isActive: false, proType: 'COMPANY', proVerifiedAt: verified, serviceProviderProfile: { id: 'sp5', hiddenAt: null } });
    expect(await isVerifiedProvider(inactive, 'u5')).toBe(false);
    const hidden = prismaWith({ isActive: true, proType: 'COMPANY', proVerifiedAt: verified, serviceProviderProfile: { id: 'sp6', hiddenAt: verified } });
    expect((await providerEligibility(hidden, 'u6')).hidden).toBe(true);
    expect(await isVerifiedCompanyProvider(hidden, 'u6')).toBe(false);
  });

  it('a plain customer or an unknown user is not eligible', async () => {
    expect(await providerEligibility(prismaWith({ isActive: true, proType: null, proVerifiedAt: null, serviceProviderProfile: null }), 'u7')).toEqual({
      verifiedPro: false,
      proType: null,
      providerId: null,
      hidden: false,
    });
    expect(await isVerifiedProvider(prismaWith(null), 'nobody')).toBe(false);
  });
});
