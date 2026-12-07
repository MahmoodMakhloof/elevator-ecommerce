/**
 * OWNER: agent "ACCOUNT" — «انضم كتاجر»: the business app's join application.
 * Backend: POST /partner-applications (public, src/partner-applications, DTO
 * CreatePartnerApplicationDto). No account is created; the team reviews it and
 * creates the trader / factory account, after which the applicant signs in
 * with the same phone.
 *
 * The reference and the submission time are kept on the device to show
 * «تحت المراجعة» (GET /partner-applications/status?ref&phone also exists).
 */

import { getJson, http, setJson } from '@montra/core';

export type PartnerKind = 'SUPPLIER' | 'CABIN_FACTORY';

export interface JoinApplicationInput {
  kind: PartnerKind;
  companyName: string;
  contactName: string;
  /** E.164 (already proven by OTP in the form). */
  phone: string;
  /** From POST /auth/otp/proof: marks the application phone-verified (an expired proof is refused). */
  phoneProof?: string;
  countryCode: string;
  /** Region / governorate (required by the API). */
  governorate: string;
  /** Geo region picked from GET /geo/countries/:code/regions (docs/GEOGRAPHY.md). */
  regionId?: string;
  city?: string;
  categoryIds?: string[];
  email?: string;
  message?: string;
}

export interface SubmittedApplication {
  reference: string;
  kind: PartnerKind;
  companyName: string;
  submittedAt: string;
  /** v10: suppliers may be approved at once (admin setting): the account is ready, sign in. */
  autoApproved?: boolean;
}

const KEY = 'montra.business.joinApplication';

export async function submitJoinApplication(input: JoinApplicationInput): Promise<SubmittedApplication> {
  const res = await http.post<{ ok: true; reference: string; autoApproved?: boolean }>('/partner-applications', input, { auth: false });
  const saved: SubmittedApplication = {
    reference: res.reference,
    ...(res.autoApproved ? { autoApproved: true } : {}),
    kind: input.kind,
    companyName: input.companyName,
    submittedAt: new Date().toISOString(),
  };
  await setJson(KEY, saved);
  return saved;
}

export function lastJoinApplication(): Promise<SubmittedApplication | null> {
  return getJson<SubmittedApplication>(KEY);
}

export function forgetJoinApplication(): Promise<void> {
  return setJson(KEY, null);
}
