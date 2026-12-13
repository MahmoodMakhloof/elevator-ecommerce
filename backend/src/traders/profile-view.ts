/**
 * What GET /traders/me returns, per caller (security review of team access).
 *
 *  - The OWNER gets the profile minus the platform's commission rates and the
 *    WhatsApp link code: the code is a bearer secret that links a phone to the
 *    business, and the dedicated endpoint (POST /trader/whatsapp/link-code)
 *    already hands it to the owner when they ask for it.
 *  - A delegated team MEMBER (SALES / ACCOUNTS acting through @MemberAccess)
 *    gets an allow-listed projection: the public face of the business, its
 *    capabilities and status flags, and nothing private to the owner (WhatsApp
 *    link, tax/commercial ids, the owner's own email/phone). The credit
 *    figures (balance, limit) are money: only a role that may read money
 *    (business-permissions.ts `money.read`) receives them.
 *
 * Pure: unit-tested in profile-view.spec.ts.
 */
import { can } from '../business/business-permissions';

/** Never in any /traders/me answer. */
export const PROFILE_HIDDEN_FIELDS = [
  'defaultCommissionRate',
  'customCommissionRate',
  'whatsappLinkCode',
  'whatsappLinkCodeExpires',
] as const;

/**
 * The fields a team member's UI reads (portal home/listings banners, business
 * app StatusBanners and session trimProfile): name, logo, verification, credit
 * pause flag, capabilities, public contact and location.
 */
export const MEMBER_PROFILE_FIELDS = [
  'id',
  'companyName',
  'companySlug',
  'description',
  'descriptionAr',
  'logo',
  'coverImage',
  'phone',
  'address',
  'city',
  'governorate',
  'country',
  'countryCode',
  'regionId',
  'openingHours',
  'isVerified',
  'isActive',
  'rating',
  'ratingCount',
  'isSupplier',
  'isCabinManufacturer',
  'creditBlocked',
  'isFoundingTrader',
  'isFoundingFactory',
  'foundingFactoryUntil',
  'createdAt',
] as const;

/** Credit figures: only for members whose role may read money. */
export const MEMBER_MONEY_FIELDS = ['commissionBalance', 'creditLimit'] as const;

export function ownerProfileView<T extends Record<string, any>>(profile: T, effectiveCreditLimit: unknown): Record<string, unknown> {
  const out: Record<string, unknown> = { ...profile };
  for (const k of PROFILE_HIDDEN_FIELDS) delete out[k];
  out.effectiveCreditLimit = effectiveCreditLimit;
  return out;
}

export function memberProfileView(
  profile: Record<string, any>,
  effectiveCreditLimit: unknown,
  role: string | null | undefined,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const k of MEMBER_PROFILE_FIELDS) if (k in profile) out[k] = profile[k];
  if (can(role, 'money.read')) {
    for (const k of MEMBER_MONEY_FIELDS) if (k in profile) out[k] = profile[k];
    out.effectiveCreditLimit = effectiveCreditLimit;
  }
  return out;
}
