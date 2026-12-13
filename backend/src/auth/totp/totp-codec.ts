import { generateSecret, generateSync, generateURI, verifySync } from 'otplib';

/**
 * Thin seam over otplib so the rest of the code (and its tests) never touches
 * the library's option shapes. RFC 6238: SHA-1, 6 digits, 30 s step — the
 * defaults every authenticator app supports.
 */
export const TOTP_STEP_SECONDS = 30;

export function generateTotpSecret(): string {
  return generateSecret();
}

export function totpUri(secret: string, accountLabel: string, issuer: string): string {
  return generateURI({ issuer, label: accountLabel, secret });
}

/** The code an authenticator shows at `nowMs` (used by tests and the break-glass script). */
export function totpCodeAt(secret: string, nowMs: number): string {
  return generateSync({ secret, epoch: Math.floor(nowMs / 1000) });
}

/**
 * The time-step number a code matches, or null. Accepts ±1 step (30 s of clock
 * drift either way). The step is what makes replay protection possible: the
 * caller refuses any step <= the last one it accepted.
 */
export function checkTotp(code: string, secret: string, nowMs: number): number | null {
  const token = (code ?? '').replace(/\s/g, '');
  if (!/^\d{6}$/.test(token)) return null;
  const result = verifySync({
    secret,
    token,
    epoch: Math.floor(nowMs / 1000),
    epochTolerance: TOTP_STEP_SECONDS,
  });
  if (!result.valid) return null;
  // delta = how many steps the matching code is from `nowMs` (-1, 0, +1).
  return Math.floor(nowMs / 1000 / TOTP_STEP_SECONDS) + result.delta;
}
