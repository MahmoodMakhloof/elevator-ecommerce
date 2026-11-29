/**
 * Customer pro verification (technician / company badge shown to traders).
 * CUSTOMER role only. Backend: backend/src/verification/verification.controller.ts
 */

import { http } from './http';
import type { ProType } from './auth';
import type { IsoDate } from './types';

/** Mirrors backend geo/countries.data PRO_DOC_KINDS. */
export type ProDocKind = 'NATIONAL_ID' | 'PROFESSION_PROOF' | 'COMMERCIAL_REGISTER' | 'TAX_CARD' | 'OTHER';
export type VerificationStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface MyVerification {
  proType: ProType | null;
  companyName: string | null;
  verifiedAt: IsoDate | null;
  latest: {
    id: string;
    type: ProType;
    companyName: string | null;
    countryCode: string;
    status: VerificationStatus;
    rejectionReason: string | null;
    createdAt: IsoDate;
  } | null;
  /** Documents the user's country asks for, per type. */
  requiredDocuments: Record<ProType, ProDocKind[]> | null;
}

export interface SubmitVerificationInput {
  type: ProType;
  /** Required for COMPANY. */
  companyName?: string;
  /** Country the documents were issued in. */
  countryCode: string;
  /** URLs from uploadVerificationDoc(); 1–10. */
  documents: Array<{ kind: ProDocKind; url: string }>;
  note?: string;
}

export function myVerification(): Promise<MyVerification> {
  return http.get('/verification/me');
}

export function submitVerification(input: SubmitVerificationInput): Promise<{ id: string; status: VerificationStatus }> {
  return http.post('/verification', input);
}
