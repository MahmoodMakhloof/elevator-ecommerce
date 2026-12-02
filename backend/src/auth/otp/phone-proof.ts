import { createHmac, timingSafeEqual } from 'crypto';
import { getJwtSecret } from '../../common/config/jwt.config';

/**
 * A short-lived, signed "this phone was just proven by an OTP" token, for
 * flows that are not a sign-in: the business app's «انضم كتاجر» form proves
 * the applicant's number with POST /auth/otp/proof, then hands the proof to
 * POST /partner-applications (`phoneProof`), which can check it with
 * verifyPhoneProof(proof, phone) and mark the application as phone-verified.
 *
 * Format: base64url(JSON{p,exp,purpose}).base64url(HMAC-SHA256). Stateless,
 * bound to one phone and one purpose, valid PHONE_PROOF_TTL_MS.
 */

export const PHONE_PROOF_TTL_MS = 30 * 60_000;
export type PhoneProofPurpose = 'partner-application';

const b64url = (b: Buffer) => b.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64url = (s: string) => Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64');

function sign(payload: string, secret: string): string {
  return b64url(createHmac('sha256', secret).update(`phone-proof:${payload}`).digest());
}

export function issuePhoneProof(
  phone: string,
  purpose: PhoneProofPurpose = 'partner-application',
  now = Date.now(),
  secret = getJwtSecret(),
): { phoneProof: string; expiresAt: string } {
  const exp = now + PHONE_PROOF_TTL_MS;
  const payload = b64url(Buffer.from(JSON.stringify({ p: phone, exp, purpose }), 'utf8'));
  return { phoneProof: `${payload}.${sign(payload, secret)}`, expiresAt: new Date(exp).toISOString() };
}

/** True when `proof` was issued for this E.164 phone and purpose and has not expired. */
export function verifyPhoneProof(
  proof: unknown,
  phone: string,
  purpose: PhoneProofPurpose = 'partner-application',
  now = Date.now(),
  secret = getJwtSecret(),
): boolean {
  if (typeof proof !== 'string' || proof.length > 600) return false;
  const [payload, mac] = proof.split('.');
  if (!payload || !mac) return false;
  const expected = Buffer.from(sign(payload, secret));
  const given = Buffer.from(mac);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return false;
  try {
    const data = JSON.parse(fromB64url(payload).toString('utf8'));
    return data?.p === phone && data?.purpose === purpose && typeof data?.exp === 'number' && data.exp > now;
  } catch {
    return false;
  }
}
