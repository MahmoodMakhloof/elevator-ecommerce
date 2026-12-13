/**
 * Pure rules for the email and password forms in Settings, mirroring the
 * trader portal (frontend-trader/app/dashboard/settings/page.tsx, Account and
 * Security tabs) and the backend (ChangePasswordDto: MinLength 10; UpdateUserDto:
 * IsEmail; AuthService.updateUser / changePassword error messages).
 */

/** Same minimum as ChangePasswordDto.newPassword and the portal's zod schema. */
export const PASSWORD_MIN = 10;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function isValidEmail(value: string): boolean {
  return EMAIL_PATTERN.test(value.trim());
}

export type PasswordStrength = 'weak' | 'fair' | 'strong';

/**
 * A hint only (the server checks just the length): length plus the variety of
 * letters, digits and symbols.
 */
export function passwordStrength(value: string): PasswordStrength {
  if (value.length < PASSWORD_MIN) return 'weak';
  let kinds = 0;
  if (/[a-z]/.test(value)) kinds += 1;
  if (/[A-Z]/.test(value)) kinds += 1;
  if (/[0-9]/.test(value)) kinds += 1;
  if (/[^A-Za-z0-9]/.test(value)) kinds += 1;
  if (value.length >= 12 && kinds >= 3) return 'strong';
  if (kinds >= 2) return 'fair';
  return 'weak';
}

export type PasswordField = 'current' | 'next' | 'confirm';
export type PasswordIssue = 'required' | 'tooShort' | 'mismatch' | 'same';

/** Client-side checks before PATCH /auth/change-password (portal order). */
export function passwordFormIssues(input: { current: string; next: string; confirm: string }): Partial<Record<PasswordField, PasswordIssue>> {
  const issues: Partial<Record<PasswordField, PasswordIssue>> = {};
  if (!input.current) issues.current = 'required';
  if (!input.next) issues.next = 'required';
  else if (input.next.length < PASSWORD_MIN) issues.next = 'tooShort';
  else if (input.next === input.current) issues.next = 'same';
  if (!input.confirm) issues.confirm = 'required';
  else if (input.confirm !== input.next) issues.confirm = 'mismatch';
  return issues;
}

/** Where a failed credential call's error belongs. */
export type CredentialErrorKind = 'wrongPassword' | 'emailTaken' | 'tooMany' | 'network' | 'other';

/**
 * PATCH /auth/me answers 400 «Current password is incorrect / is required…»
 * and 409 «Email already in use»; PATCH /auth/change-password answers 401
 * «Current password is incorrect». The messages are not translated by the API,
 * so they are matched here and shown in the app's own words.
 */
export function classifyCredentialError(status: number, message: string): CredentialErrorKind {
  if (status === 0) return 'network';
  if (status === 409) return 'emailTaken';
  if (status === 429) return 'tooMany';
  if (status === 401) return 'wrongPassword';
  if (status === 400 && /current password/i.test(message)) return 'wrongPassword';
  return 'other';
}
