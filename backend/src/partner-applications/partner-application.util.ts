/** Pure helpers for partner applications (no Nest/Prisma imports: unit-testable). */

const REJECTION_PREFIX = 'سبب الرفض:';

/**
 * The reason an applicant may read: the last "سبب الرفض: …" line the admin
 * queue appends to the notes. Other notes are internal and never returned.
 */
export function rejectionReason(adminNotes: string | null | undefined): string | null {
  if (!adminNotes) return null;
  const lines = adminNotes.split('\n').map((l) => l.trim()).filter((l) => l.startsWith(REJECTION_PREFIX));
  const last = lines[lines.length - 1];
  const reason = last?.slice(REJECTION_PREFIX.length).trim();
  return reason || null;
}

/**
 * Stored forms of one phone: E.164, plus the local Egyptian form rows created
 * before December 2026 used ("01012345678").
 */
export function storedPhoneForms(e164: string): string[] {
  const forms = [e164];
  const eg = /^\+20(1\d{9})$/.exec(e164);
  if (eg) forms.push(`0${eg[1]}`);
  return forms;
}

const PW_UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const PW_LOWER = 'abcdefghijkmnpqrstuvwxyz';
const PW_DIGITS = '23456789';
const PW_SYMBOLS = '@#%+=!?';

/**
 * A temporary password for an account opened by an admin approval: 16
 * characters from a crypto RNG, with at least one upper, lower, digit and
 * symbol, and no look-alike characters (0/O, 1/l/I) since it may be read out.
 * `pick(n)` returns a uniform integer in [0, n) (crypto.randomInt in production).
 */
export function temporaryPassword(pick: (n: number) => number, length = 16): string {
  const all = PW_UPPER + PW_LOWER + PW_DIGITS + PW_SYMBOLS;
  const chars = [PW_UPPER, PW_LOWER, PW_DIGITS, PW_SYMBOLS].map((set) => set[pick(set.length)]);
  while (chars.length < Math.max(12, length)) chars.push(all[pick(all.length)]);
  // Fisher–Yates so the guaranteed classes are not always first.
  for (let i = chars.length - 1; i > 0; i--) {
    const j = pick(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

/** Whether a new supplier application opens its account at once (partners.autoApproveSuppliers). */
export function shouldAutoApprove(p: { kind: string; phoneVerified: boolean; settingOn: boolean }): boolean {
  return p.settingOn && p.phoneVerified && p.kind === 'SUPPLIER';
}
