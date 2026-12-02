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
